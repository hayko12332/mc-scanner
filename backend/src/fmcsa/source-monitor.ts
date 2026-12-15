import { Logger } from '@nestjs/common';
import { config } from '../config.js';

/** Re-alert about a source that is still failing at most this often. */
const REALERT_MS = 6 * 3_600_000;
/** A source has to fail for this long, with no good answer in between, before the owner hears about it. */
const GRACE_MS = 15 * 60_000;
/** After an alert, it has to answer for this long before "is back" is sent; a failure in between continues the same outage. */
const STABLE_MS = 30 * 60_000;

interface State {
  failingSince: number;
  /** When the owner was last told; null = not yet. */
  lastAlert: number | null;
  lastError: string;
  /** First good answer after the last failure; null while it is still failing. */
  okSince: number | null;
}

export interface MonitorOptions {
  send: (text: string) => Promise<unknown>;
  now?: () => number;
}

/**
 * Watches FMCSA open-data sources. When a dataset keeps failing (removed, renamed, schema changed, outage) the
 * owner gets a Telegram message, again every few hours while it stays down, and once more when it is steady again.
 * Short blips, such as the portal throttling us (HTTP 429) for a minute, are retried and never reported.
 */
export class SourceMonitor {
  private readonly logger = new Logger(SourceMonitor.name);
  private readonly failing = new Map<string, State>();
  private readonly now: () => number;

  constructor(private readonly o: MonitorOptions) {
    this.now = o.now ?? Date.now;
  }

  /** Datasets that are failing right now, with the last error. */
  status(): Record<string, string> {
    return Object.fromEntries([...this.failing].filter(([, s]) => s.okSince === null).map(([name, s]) => [name, s.lastError]));
  }

  failed(name: string, error: string) {
    const now = this.now();
    const s: State = this.failing.get(name) ?? { failingSince: now, lastAlert: null, lastError: '', okSince: null };
    s.lastError = error;
    s.okSince = null;
    this.failing.set(name, s);
    if (now - s.failingSince < GRACE_MS) return;
    if (s.lastAlert !== null && now - s.lastAlert < REALERT_MS) return;
    s.lastAlert = now;
    const since = new Date(s.failingSince).toISOString().slice(0, 16);
    const throttled = /\b429\b/.test(error);
    void this.alert(throttled
      ? `⚠️ FMCSA data portal is limiting our requests: ${name} (since ${since} UTC)\nError: ${error}\n`
        + 'Too many requests for now; it is retried and usually clears up by itself. New MC leads may load slowly or come back incomplete.'
      : `⚠️ FMCSA data source not answering: ${name} (failing since ${since} UTC)\nError: ${error}\n`
        + 'The site keeps working on the other sources where it can. If the dataset was removed or renamed, the code needs an update.');
  }

  ok(name: string) {
    const s = this.failing.get(name);
    if (!s) return;
    const now = this.now();
    // The owner never heard about it: a blip, forget it.
    if (s.lastAlert === null) return void this.failing.delete(name);
    s.okSince ??= now;
    if (now - s.okSince < STABLE_MS) return;
    this.failing.delete(name);
    void this.alert(`✅ FMCSA data source is back: ${name}`);
  }

  private async alert(text: string) {
    this.logger.warn(text.replace(/\n/g, ' | '));
    try {
      await this.o.send(text);
    } catch (e) {
      this.logger.warn(`Could not send source alert: ${(e as Error).message}`);
    }
  }
}

/** Plain-text Telegram message to the site owner; does nothing when the bot or owner id is not configured. */
async function sendToOwner(text: string) {
  if (!config.telegramBotToken || !config.ownerTelegramId) return;
  const res = await fetch(`https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: config.ownerTelegramId, text, link_preview_options: { is_disabled: true } }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
  if (!data.ok) throw new Error(data.description ?? `HTTP ${res.status}`);
}

/** One monitor for the whole server. */
export const sourceMonitor = new SourceMonitor({ send: sendToOwner });
