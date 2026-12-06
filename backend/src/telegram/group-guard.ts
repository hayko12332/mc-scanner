import { Logger } from '@nestjs/common';

// Keeps spam bots out of the community group (only that group — the bot may sit in other people's groups too).
//
// 1. Someone joins → they are muted and get an "I'm human" button. Pressing it (only they can) unmutes them.
//    No press within CAPTCHA_MS → removed from the group (a kick: a real person can join again).
// 2. A non-admin writes Chinese/Japanese/Korean characters → the message is deleted and the sender banned.
//    That is what the bots post: text that looks like noise to slip past filters, with the actual ad in their profile.
//
// Needs the bot to be an admin with "Delete messages" and "Ban users". Without them every call fails quietly (logged).
// Pending checks live in memory; after a restart the button still works (the user id is in the button), only the
// kick for not pressing is lost — that person just stays muted.

interface User { id: number; is_bot?: boolean; first_name?: string; last_name?: string; username?: string }
export interface GuardMessage {
  message_id: number;
  chat: { id: number; type: string };
  from?: User;
  text?: string;
  caption?: string;
  new_chat_members?: User[];
}
export interface GuardDeps {
  call: (method: string, body: unknown) => Promise<unknown>;
  /** The community group's chat id (0 = none configured: the guard does nothing). */
  groupId: () => number;
  track: (event: string, user: User, props?: Record<string, unknown>) => Promise<unknown>;
}

/** How long a new member has to press the button. */
export const CAPTCHA_MS = 10 * 60_000;
const BUTTON = 'human:';
/** Two or more Han / Hiragana / Katakana / Hangul characters. */
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
export const looksCjk = (s: string) => (s.match(CJK)?.length ?? 0) >= 2;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nameOf = (u: User) => [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || 'there';

const PERMISSIONS = ['can_send_messages', 'can_send_audios', 'can_send_documents', 'can_send_photos', 'can_send_videos',
  'can_send_video_notes', 'can_send_voice_notes', 'can_send_polls', 'can_send_other_messages', 'can_add_web_page_previews',
  'can_change_info', 'can_invite_users', 'can_pin_messages', 'can_manage_topics'];
/** All false = muted; all true = back to the group's normal rules. */
const perms = (allowed: boolean) => Object.fromEntries(PERMISSIONS.map((p) => [p, allowed]));

export class GroupGuard {
  private readonly logger = new Logger(GroupGuard.name);
  /** "chat:user" → the button message and the kick timer. */
  private readonly pending = new Map<string, { messageId: number; timer: ReturnType<typeof setTimeout> }>();

  constructor(private readonly api: GuardDeps) {}

  private ours(chatId: number) {
    const g = this.api.groupId();
    return g !== 0 && chatId === g;
  }

  private quiet(method: string, body: Record<string, unknown>) {
    return this.api.call(method, body).then(() => true, (e: Error) => {
      this.logger.warn(`${method} in ${String(body.chat_id)} failed: ${e.message}`);
      return false;
    });
  }

  /** A message in some group. Returns true when the guard dealt with it (nothing else should). */
  async handleMessage(m: GuardMessage): Promise<boolean> {
    if (!this.ours(m.chat.id)) return false;
    if (m.new_chat_members?.length) {
      // Hide the "X joined the group" line, then check each person (not bots an admin adds).
      await this.quiet('deleteMessage', { chat_id: m.chat.id, message_id: m.message_id });
      for (const u of m.new_chat_members) if (!u.is_bot) await this.challenge(m.chat.id, u);
      return true;
    }
    const text = `${m.text ?? ''} ${m.caption ?? ''}`;
    if (!m.from || m.from.is_bot || !looksCjk(text)) return false;
    // Admins may write anything.
    const member = (await this.api.call('getChatMember', { chat_id: m.chat.id, user_id: m.from.id }).catch(() => null)) as { status?: string } | null;
    if (member?.status === 'administrator' || member?.status === 'creator') return false;
    await this.quiet('deleteMessage', { chat_id: m.chat.id, message_id: m.message_id });
    await this.quiet('banChatMember', { chat_id: m.chat.id, user_id: m.from.id, revoke_messages: true });
    this.clear(m.chat.id, m.from.id, true);
    this.logger.log(`Banned ${m.from.id} in the group for CJK spam`);
    await this.api.track('group_spam_banned', m.from, { text: text.trim().slice(0, 200) }).catch(() => undefined);
    return true;
  }

  private async challenge(chatId: number, u: User) {
    if (!(await this.quiet('restrictChatMember', { chat_id: chatId, user_id: u.id, permissions: perms(false) }))) return;
    const sent = (await this.api.call('sendMessage', {
      chat_id: chatId,
      text: [
        `👋 Welcome, <a href="tg://user?id=${u.id}">${esc(nameOf(u))}</a>! Tap the button within 10 minutes to confirm you're a person — then you can write in the group.`,
        '🇷🇺 Нажмите кнопку в течение 10 минут, чтобы писать в группе.',
      ].join('\n\n'),
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [[{ text: "✅ I'm human · Я человек", callback_data: `${BUTTON}${u.id}` }]] },
    }).catch((e: Error) => { this.logger.warn(`Captcha message failed: ${e.message}`); return null; })) as { message_id?: number } | null;
    this.clear(chatId, u.id, true);
    const timer = setTimeout(() => void this.expire(chatId, u), CAPTCHA_MS);
    timer.unref?.();
    this.pending.set(`${chatId}:${u.id}`, { messageId: sent?.message_id ?? 0, timer });
  }

  /** Didn't press in time: remove from the group (ban + unban = kick, they can join again). */
  private async expire(chatId: number, u: User) {
    if (!this.pending.has(`${chatId}:${u.id}`)) return;
    this.clear(chatId, u.id, false);
    await this.quiet('banChatMember', { chat_id: chatId, user_id: u.id });
    await this.quiet('unbanChatMember', { chat_id: chatId, user_id: u.id, only_if_banned: true });
    await this.api.track('group_captcha_kicked', u).catch(() => undefined);
  }

  /** Forget a pending check and delete its button message. */
  private clear(chatId: number, userId: number, stopTimer: boolean) {
    const key = `${chatId}:${userId}`;
    const p = this.pending.get(key);
    if (!p) return;
    if (stopTimer) clearTimeout(p.timer);
    this.pending.delete(key);
    if (p.messageId) void this.quiet('deleteMessage', { chat_id: chatId, message_id: p.messageId });
  }

  /** A button press. Returns true when it was the "I'm human" button (answered here). */
  async handleButton(q: { id: string; from: User; data?: string; message?: { message_id: number; chat: { id: number } } }): Promise<boolean> {
    if (!q.data?.startsWith(BUTTON) || !q.message) return false;
    const chatId = q.message.chat.id;
    if (Number(q.data.slice(BUTTON.length)) !== q.from.id) {
      await this.quiet('answerCallbackQuery', { callback_query_id: q.id, text: 'This button is for the new member.', show_alert: true });
      return true;
    }
    await this.quiet('restrictChatMember', { chat_id: chatId, user_id: q.from.id, permissions: perms(true) });
    await this.quiet('answerCallbackQuery', { callback_query_id: q.id, text: 'Thanks — welcome to the group! 👋' });
    // After a restart the check is not in memory: delete the button message itself.
    if (this.pending.has(`${chatId}:${q.from.id}`)) this.clear(chatId, q.from.id, true);
    else await this.quiet('deleteMessage', { chat_id: chatId, message_id: q.message.message_id });
    await this.api.track('group_captcha_passed', q.from).catch(() => undefined);
    return true;
  }
}
