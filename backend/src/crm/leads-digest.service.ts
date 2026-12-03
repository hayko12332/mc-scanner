import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { config } from '../config.js';
import { db } from '../db.js';
import { CarriersService } from '../fmcsa/carriers.service.js';
import type { Carrier } from '../fmcsa/fmcsa.types.js';
import { mailReady, sendMail } from '../mail/mailer.js';
import { CrmStore } from './crm.store.js';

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
    if (!leads || !leads.carriers.length) return 0;

    const { subject, text, htmlBody } = this.content(leads.carriers, leads.date);
    let sent = 0;
    for (const u of recipients) {
      const unsub = `${config.publicUrl}/api/crm/digest/off?u=${u.id}&t=${encodeURIComponent(u.token)}`;
      try {
        await sendMail({
          to: u.email,
          subject,
          text: `${text}\n\nSee them: ${config.publicUrl}/new-mc-leads\n\nStop these emails: ${unsub}`,
          html: `${htmlBody}
      <p style="margin:24px 0"><a href="${config.publicUrl}/new-mc-leads" style="background:#111;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:600">See today's new leads</a></p>
      <p style="color:#8a8a8a;font-size:12px;line-height:1.6">You get this because you have a HaulPanel account. <a href="${unsub}" style="color:#8a8a8a">Unsubscribe from the daily leads email</a>.</p>`,
        });
        await this.store.digestSent(u.id, u.token, today);
        sent++;
      } catch (e) {
        this.logger.warn(`Digest to ${u.email}: ${(e as Error).message}`);
      }
    }
    if (sent) this.logger.log(`Leads digest sent to ${sent} user(s): ${leads.carriers.length} new carriers on ${leads.date}`);
    return sent;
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
    const htmlBody = `<div style="font-family:system-ui,-apple-system,Arial,sans-serif;max-width:560px">
      <h2 style="margin:0 0 4px;font-size:20px">${n} new motor carrier${s} today</h2>
      <p style="color:#444;margin:4px 0 16px;line-height:1.5">Granted FMCSA operating authority on ${esc(nice)} — fresh MC numbers you can reach before anyone else.</p>
      <ul style="color:#222;line-height:1.8;padding-left:18px;margin:0">${htmlList}</ul>`;
    return { subject, text, htmlBody };
  }
}
