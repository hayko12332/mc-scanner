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

/** What a site page shows while its data can't be read: a person gets a way on, a crawler gets a 503 to retry. */
const UNAVAILABLE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Back in a moment | HaulPanel</title>
<style>body{font-family:system-ui,sans-serif;max-width:520px;margin:15vh auto;padding:0 16px;color:#111;line-height:1.5}a{color:#2563eb}</style></head>
<body><h1>Back in a moment</h1><p>This page is briefly unavailable. Please try again in a few minutes.</p>
<p><a href="/">Open HaulPanel</a></p></body></html>`;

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
    }, (e: Error) => {
      // The database is down (quota, restart): a 500 tells Google the page is broken and it drops it from the index;
      // a 503 with Retry-After says "come back later" and the page keeps its place.
      Logger.error(`Site page ${req.path} failed: ${e?.message ?? String(e)}`, undefined, 'Site');
      res.setHeader('Retry-After', '1800');
      res.setHeader('Cache-Control', 'no-store');
      res.status(503).type('html').send(UNAVAILABLE);
    });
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
