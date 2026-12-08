import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { config } from './config.js';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { indexHtml, seoHtml, seoPageFor } from './seo.js';
import { isSitePath, sitePage } from './site/router.js';

const DIST = fileURLToPath(new URL('../../frontend/dist', import.meta.url));

// A failed background query (database down, over its plan's quota) must not take the whole site down with it:
// log it and keep serving — the pages and the app that don't need the database still work.
process.on('unhandledRejection', (e) => Logger.error(`Unhandled rejection: ${(e as Error)?.message ?? String(e)}`, (e as Error)?.stack, 'Process'));

async function bootstrap() {
  // rawBody: webhooks (Resend receiving) are checked against the exact bytes that were signed.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  // Spreadsheet imports and AI file uploads (base64) can be larger than the default 100 kB.
  app.useBodyParser('json', { limit: '40mb' });
  // Load documents (PDF, photos) are uploaded as raw bytes.
  app.useBodyParser('raw', { type: 'application/octet-stream', limit: '12mb' });
  app.setGlobalPrefix('api');
  // The site lives on its own domain now: pages opened on the old Render address move there for good.
  // The API stays reachable on both (old bot buttons, keep-alive), and so do Google's verification files.
  const home = config.canonicalHost;
  if (home) {
    app.use((req: { method: string; hostname: string; originalUrl: string }, res: { redirect: (code: number, url: string) => void }, next: () => void) => {
      const page = (req.method === 'GET' || req.method === 'HEAD') && !req.originalUrl.startsWith('/api/') && !/^\/google[0-9a-f]+\.html$/.test(req.originalUrl);
      if (page && req.hostname.endsWith('.onrender.com')) return res.redirect(301, `https://${home}${req.originalUrl}`);
      next();
    });
  }
  // Server-rendered public pages: feature pages, the carrier directory, a page per MC number, and the sitemaps.
  app.use((req: { method: string; path: string; query: Record<string, unknown> }, res: {
    status: (c: number) => { type: (t: string) => { send: (b: string) => void } }; redirect: (c: number, u: string) => void; setHeader: (k: string, v: string) => void
  }, next: (e?: unknown) => void) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/')) return next();
    // Also /es/… and /ru/…: every site page exists in Spanish and Russian.
    if (!isSitePath(req.path)) return next();
    sitePage(req.path, req.query).then((r) => {
      if (!r) return next();
      if (r.redirect) return res.redirect(r.status, r.redirect);
      if (r.maxAge) res.setHeader('Cache-Control', `public, max-age=${r.maxAge}`);
      res.status(r.status).type(r.type === 'xml' ? 'application/xml' : 'html').send(r.body);
    }, next);
  });
  // One address per page for search engines: "/mc-number-lookup/" → "/mc-number-lookup"; addresses that don't exist
  // answer 404 (with the app, so a person still lands on the home page) instead of a "soft 404" 200.
  app.use((req: { method: string; path: string; originalUrl: string }, res: {
    redirect: (code: number, url: string) => void; status: (c: number) => { type: (t: string) => { send: (b: string) => void } }
  }, next: () => void) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/') || req.path === '/') return next();
    if (req.path.length > 1 && req.path.endsWith('/')) {
      return res.redirect(301, req.path.replace(/\/+$/, '') + req.originalUrl.slice(req.path.length));
    }
    if (seoPageFor(req.path) || /^\/google[0-9a-f]+\.html$/.test(req.path)) return next();
    let file = req.path;
    try { file = decodeURIComponent(req.path); } catch { /* keep as typed */ }
    if (!file.includes('..') && existsSync(DIST + file)) return next();
    const html = indexHtml();
    if (/\.[a-z0-9]{2,5}$/i.test(req.path) || !html) return res.status(404).type('text').send('Not found');
    res.status(404).type('html').send(html.replace(/<meta name="robots" content="[^"]*"/, '<meta name="robots" content="noindex"'));
  });
  // Search pages (/new-mc-leads, /mc-number-lookup, /mc-scanner) and the Spanish / Russian home pages (/es, /ru):
  // the app with their own title, text and language.
  app.use((req: { method: string; path: string }, res: { type: (t: string) => { send: (b: string) => void } }, next: () => void) => {
    const hit = (req.method === 'GET' || req.method === 'HEAD') ? seoPageFor(req.path) : null;
    const html = hit ? indexHtml() : null;
    if (!hit || !html) return next();
    res.type('html').send(seoHtml(html, hit.path, hit.page, hit.lang));
  });
  app.enableShutdownHooks();
  await app.listen(config.port);
  Logger.log(`HaulPanel on http://localhost:${config.port}`, 'Bootstrap');
}
await bootstrap();
