import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { config } from '../config.js';
import { db } from '../db.js';
import { CarriersService } from '../fmcsa/carriers.service.js';
import type { Carrier } from '../fmcsa/fmcsa.types.js';
import { mailReady, sendMail } from '../mail/mailer.js';
import { CrmStore } from './crm.store.js';
import { ProspectsStore, type Prospect } from './prospects.store.js';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ymd = (d: Date) => d.toISOString().slice(0, 10);

/**
 * A daily "new MC leads today" email to signed-up users — a reason to come back every morning, and a reason to
 * register in the first place. Opt-out (a one-click unsubscribe link in every message), at most one per user per day,
 * and only real content is ever sent: if FMCSA has published no fresh carriers for the last few days, nothing goes out.
 */
@Injectable()
export class LeadsDigestService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(LeadsDigestService.name);
  private timer?: NodeJS.Timeout;
  private store: CrmStore | null = null;
  private pipeline: ProspectsStore | null = null;

  constructor(private readonly carriers: CarriersService) {}

  onApplicationBootstrap() {
    // Only in production (never send real email from a developer's machine) and only with a database.
    if (!db() || !config.onRender) return;
    const run = () => void this.run().catch((e: Error) => this.logger.warn(`Leads digest: ${e.message}`));
    setTimeout(run, 6 * 60_000).unref();
    this.timer = setInterval(run, 3600_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** The most recent day (within the last few) FMCSA has published new carriers for; FMCSA's census lags a day or two. */
  private async latestLeads() {
    for (let back = 1; back <= 4; back++) {
      const day = ymd(new Date(Date.now() - back * 86_400_000));
      const leads = await this.carriers.newOn(day, 'carrier');
      if (leads.carriers.length) return leads;
    }
    return null;
  }

  async run(): Promise<number> {
    const pool = db();
    if (!pool || !mailReady()) return 0;
    // US morning only: the hourly timer fires the digest once a day, at 13:00–15:00 UTC (≈ 8–10am ET).
    const hour = new Date().getUTCHours();
    if (hour < 13 || hour >= 15) return 0;
    this.store ??= new CrmStore(pool);
    const today = ymd(new Date());
    const recipients = await this.store.digestRecipients(today);
    if (!recipients.length) return 0;
    const leads = await this.latestLeads();
    // Call-backs the dispatcher set for today (or missed) in the sales pipeline come first in their email.
    this.pipeline ??= new ProspectsStore(pool, this.store.ready);
    const due = await this.pipeline.dueFor(recipients.map((u) => u.id), today).catch((e: Error) => {
      this.logger.warn(`Digest call-backs: ${e.message}`);
      return new Map<number, Prospect[]>();
    });
    const news = leads?.carriers.length ? this.content(leads.carriers, leads.date) : null;

    let sent = 0;
    for (const u of recipients) {
      const calls = due.get(u.id) ?? [];
      // Only real content: no fresh leads and nothing to call back → no email today.
      if (!news && !calls.length) continue;
      const cb = calls.length ? this.callbacks(calls) : null;
      const subject = cb ? (news ? `${cb.subject} · ${news.subject}` : `${cb.subject} — HaulPanel`) : news!.subject;
      const unsub = `${config.publicUrl}/api/crm/digest/off?u=${u.id}&t=${encodeURIComponent(u.token)}`;
      const button = news
        ? { href: `${config.publicUrl}/new-mc-leads`, label: "See today's new leads" }
        : { href: `${config.publicUrl}/#/crm?pipeline`, label: 'Open your pipeline' };
      try {
        await sendMail({
          to: u.email,
          subject,
          text: `${[cb?.text, news?.text].filter(Boolean).join('\n\n')}\n\n${news ? `See them: ${config.publicUrl}/new-mc-leads\n` : ''}${cb ? `Your pipeline: ${config.publicUrl}/#/crm?pipeline\n` : ''}\nStop these emails: ${unsub}`,
          html: `<div style="font-family:system-ui,-apple-system,Arial,sans-serif;max-width:560px">${cb?.html ?? ''}${news?.htmlBody ?? ''}
      <p style="margin:24px 0"><a href="${button.href}" style="background:#111;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:600">${button.label}</a></p>
      <p style="color:#8a8a8a;font-size:12px;line-height:1.6">You get this because you have a HaulPanel account. <a href="${unsub}" style="color:#8a8a8a">Unsubscribe from the daily leads email</a>.</p></div>`,
        });
        await this.store.digestSent(u.id, u.token, today);
        sent++;
      } catch (e) {
        this.logger.warn(`Digest to ${u.email}: ${(e as Error).message}`);
      }
    }
    if (sent) this.logger.log(`Leads digest sent to ${sent} user(s)${leads ? `: ${leads.carriers.length} new carriers on ${leads.date}` : ''}`);
    return sent;
  }

  /** Today's call-backs from the sales pipeline: who, their phone, and the last note. */
  callbacks(list: Prospect[]) {
    const n = list.length;
    const subject = `${n} call-back${n === 1 ? '' : 's'} due today`;
    const shown = list.slice(0, 10);
    const more = n > shown.length ? n - shown.length : 0;
    const line = (p: Prospect) => [p.name, p.phone, p.notes ? `“${p.notes.slice(0, 80)}${p.notes.length > 80 ? '…' : ''}”` : ''].filter(Boolean).join(' · ');
    const text = `${subject}:\n${shown.map((p) => `• ${line(p)}`).join('\n')}${more ? `\n…and ${more} more` : ''}`;
    const html = `<h2 style="margin:0 0 4px;font-size:20px">${esc(subject)}</h2>
      <p style="color:#444;margin:4px 0 12px;line-height:1.5">From your sales pipeline:</p>
      <ul style="color:#222;line-height:1.8;padding-left:18px;margin:0 0 24px">${shown.map((p) => `<li>${esc(line(p))}</li>`).join('')}${more ? `<li>…and ${more} more</li>` : ''}</ul>`;
    return { subject, text, html };
  }

  /** The email body: how many new carriers, with a handful of example company names/states. */
  content(carriers: Carrier[], date: string) {
    const n = carriers.length;
    const nice = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
    const s = n === 1 ? '' : 's';
    const sample = carriers.slice(0, 5).map((c) => ({ name: c.dbaName || c.legalName || `MC-${c.mc}`, state: c.state }));
    const subject = `${n} new motor carrier${s} got authority (${nice}) — HaulPanel`;
    const line = (name: string, state: string) => `${name}${state ? `, ${state}` : ''}`;
    const text = `${n} new motor carrier${s} were granted FMCSA operating authority on ${nice} — fresh MC numbers you can reach before anyone else.\n\n${sample.map((x) => `• ${line(x.name, x.state)}`).join('\n')}`;
    const htmlList = sample.map((x) => `<li>${esc(line(x.name, x.state))}</li>`).join('');
    const htmlBody = `
      <h2 style="margin:0 0 4px;font-size:20px">${n} new motor carrier${s} today</h2>
      <p style="color:#444;margin:4px 0 16px;line-height:1.5">Granted FMCSA operating authority on ${esc(nice)} — fresh MC numbers you can reach before anyone else.</p>
      <ul style="color:#222;line-height:1.8;padding-left:18px;margin:0">${htmlList}</ul>`;
    return { subject, text, htmlBody };
  }
}
