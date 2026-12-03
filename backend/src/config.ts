import { fileURLToPath } from 'node:url';

const env = (name: string) => (process.env[name] ?? '').trim();

export const config = {
  port: Number(process.env.PORT ?? 3000),
  // Optional Socrata app token: raises data.transportation.gov rate limits.
  socrataAppToken: env('SOCRATA_APP_TOKEN'),
  // SAFER's firewall bans an IP for a few minutes after ~430 requests in 90 s
  // (~5 req/s), so the whole server stays well below that.
  saferRequestsPerSecond: Number(process.env.SAFER_RPS ?? 1.5),

  // Analytics storage: Postgres when set (e.g. a free Neon database), else a local file.
  databaseUrl: env('DATABASE_URL'),
  analyticsFile: env('ANALYTICS_FILE') || fileURLToPath(new URL('../data/analytics.ndjson', import.meta.url)),

  // Telegram bot (token from @BotFather). It opens the site as a Telegram Mini App.
  telegramBotToken: env('TELEGRAM_BOT_TOKEN'),
  // Invite link of the community group (https://t.me/...), shown in the bot and on the site.
  telegramGroupUrl: env('TELEGRAM_GROUP_URL'),
  // Numeric chat id of the community group the bot posts announcements/changelogs to (e.g. -1004451074886).
  telegramGroupId: Number(env('TELEGRAM_GROUP_ID')) || 0,
  // Secret for POST /api/telegram/announce, so changelogs are posted from the server (the bot token never
  // leaves it) instead of curling the Telegram API from a laptop. Empty = the endpoint is disabled.
  announceKey: env('ANNOUNCE_KEY'),
  // The owner's Telegram user id: the bot messages them about new visitors, /start and suggestions.
  // They must have opened the bot once. Empty = no alerts.
  ownerTelegramId: Number(env('OWNER_TELEGRAM_ID')) || 0,
  // The owner's own browser visitor ids (comma-separated), so their visits are not reported.
  ownerVisitorIds: env('OWNER_VISITOR_IDS').split(',').map((s) => s.trim()).filter(Boolean),
  // Google OAuth client id (public): "Sign in with Google" for the dispatcher CRM, and Google Sheets export.
  googleClientId: env('GOOGLE_CLIENT_ID'),
  // The site's own domain: page requests on the old *.onrender.com address are redirected here (empty = no redirect).
  canonicalHost: env('CANONICAL_HOST'),
  // Product name used in emails.
  brandName: env('BRAND_NAME') || 'HaulPanel',
  // Email (sign-up verification and password reset codes) is sent through Resend (https://resend.com).
  resendApiKey: env('RESEND_API_KEY'),
  mailFrom: env('MAIL_FROM') || 'HaulPanel <no-reply@haulpanel.com>',
  mailReplyTo: env('MAIL_REPLY_TO'),
  onRender: env('RENDER') === 'true',
  // Motive (ELD) API terms need Motive's written OK before other carriers connect; switch on after it (MOTIVE_ENABLED=1).
  motiveEnabled: env('MOTIVE_ENABLED') === '1',
  // QuickBooks Online app (developer.intuit.com → Keys & credentials). QBO_SANDBOX=1 uses the sandbox companies.
  qboClientId: env('QBO_CLIENT_ID'),
  qboClientSecret: env('QBO_CLIENT_SECRET'),
  qboSandbox: env('QBO_SANDBOX') === '1',
  // Inbound email (Resend receiving): the domain of boards' load-alert addresses, e.g. in.haulpanel.com, and the
  // signing secret of the Resend webhook (whsec_…). Both empty = the inbox is off.
  inboundDomain: env('INBOUND_DOMAIN').toLowerCase(),
  resendWebhookSecret: env('RESEND_WEBHOOK_SECRET'),
  // Local development only: lets /api/crm/auth/dev log in without Google. Never set on the server.
  crmDevLogin: env('CRM_DEV_LOGIN') === '1' && env('RENDER') !== 'true',
  // Public https address of the site; Render sets RENDER_EXTERNAL_URL automatically.
  publicUrl: (env('PUBLIC_URL') || env('RENDER_EXTERNAL_URL')).replace(/\/+$/, ''),
  // Render's free plan puts the service to sleep after 15 idle minutes and the next visitor (or Telegram
  // Mini App) waits ~1 minute for it to wake up. Pinging our own public URL keeps it awake; one service
  // running all month fits in the free 750 instance-hours. On by default on Render, KEEP_ALIVE=0 turns it off.
  keepAlive: env('KEEP_ALIVE') ? env('KEEP_ALIVE') !== '0' : env('RENDER') === 'true',
};
