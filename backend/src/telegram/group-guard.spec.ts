import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../config.js';
import { CAPTCHA_MS, looksCjk } from './group-guard.js';
import { TelegramService, type TgUpdate } from './telegram.service.js';

const GROUP = -100500;
const newbie = { id: 55, first_name: 'Bot<x>' };
const chat = { id: GROUP, type: 'supergroup' };

describe('group guard', () => {
  let sent: { method: string; body: Record<string, unknown> }[];
  let status: string;
  let analytics: { recordServer: ReturnType<typeof vi.fn>; recordFeedback: ReturnType<typeof vi.fn> };
  let bot: TelegramService;
  const calls = (m: string) => sent.filter((s) => s.method === m).map((s) => s.body);

  beforeEach(() => {
    Object.assign(config, { telegramBotToken: '1:TEST', publicUrl: 'https://scanner.example', ownerTelegramId: 0, telegramGroupId: GROUP });
    sent = [];
    status = 'member';
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: { body: string }) => {
      const method = url.split('/').pop()!;
      sent.push({ method, body: JSON.parse(init.body) });
      const result = method === 'sendMessage' ? { message_id: 900 } : method === 'getChatMember' ? { status } : true;
      return new Response(JSON.stringify({ ok: true, result }));
    }));
    analytics = { recordServer: vi.fn(async () => {}), recordFeedback: vi.fn(async () => {}) };
    bot = new TelegramService(analytics as never);
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  const join = (chatId = GROUP): TgUpdate => ({
    update_id: 1, message: { message_id: 10, chat: { ...chat, id: chatId }, from: newbie, new_chat_members: [newbie] },
  });
  const say = (text: string, from: { id: number; first_name: string } = newbie, chatId = GROUP): TgUpdate => ({
    update_id: 2, message: { message_id: 11, chat: { ...chat, id: chatId }, from, text },
  });
  const press = (by: number): TgUpdate => ({
    update_id: 3, callback_query: { id: 'q', from: { id: by, first_name: 'X' }, data: `human:${newbie.id}`, message: { message_id: 900, chat } },
  });

  it('recognizes CJK text, not English, Russian or Spanish', () => {
    expect(looksCjk('日簨陆百🧧: 90oo+')).toBe(true);
    expect(looksCjk('안녕하세요')).toBe(true);
    expect(looksCjk('Need a dispatcher for my box truck 🚚')).toBe(false);
    expect(looksCjk('Нужен диспетчер, ¿alguien?')).toBe(false);
    expect(looksCjk('one 中 char')).toBe(false);
  });

  it('mutes a newcomer, hides the join line and asks to press the button', async () => {
    await bot.handle(join());
    expect(calls('deleteMessage')).toEqual([{ chat_id: GROUP, message_id: 10 }]);
    const r = calls('restrictChatMember')[0];
    expect(r.user_id).toBe(55);
    expect(Object.values(r.permissions as object).every((v) => v === false)).toBe(true);
    const msg = calls('sendMessage')[0];
    expect(String(msg.text)).toContain('Bot&lt;x&gt;');
    expect(JSON.stringify(msg.reply_markup)).toContain('"callback_data":"human:55"');
  });

  it('only the newcomer can press; pressing unmutes and removes the button message', async () => {
    await bot.handle(join());
    sent = [];
    await bot.handle(press(77));
    expect(calls('answerCallbackQuery')[0]).toMatchObject({ show_alert: true });
    expect(calls('restrictChatMember')).toHaveLength(0);
    await bot.handle(press(55));
    const r = calls('restrictChatMember')[0];
    expect(Object.values(r.permissions as object).every((v) => v === true)).toBe(true);
    expect(calls('deleteMessage')).toEqual([{ chat_id: GROUP, message_id: 900 }]);
    expect(analytics.recordServer).toHaveBeenCalledWith('group_captcha_passed', {}, expect.objectContaining({ id: 55 }));
  });

  it('removes a newcomer who does not press in time (kick: can join again)', async () => {
    vi.useFakeTimers();
    await bot.handle(join());
    sent = [];
    await vi.advanceTimersByTimeAsync(CAPTCHA_MS + 1000);
    expect(calls('banChatMember')[0]).toMatchObject({ user_id: 55 });
    expect(calls('unbanChatMember')[0]).toMatchObject({ user_id: 55, only_if_banned: true });
    expect(calls('deleteMessage')).toEqual([{ chat_id: GROUP, message_id: 900 }]);
  });

  it('deletes CJK spam and bans the sender; normal messages and admins are left alone', async () => {
    await bot.handle(say('Looking for a dispatcher'));
    expect(sent).toHaveLength(0);
    await bot.handle(say('日簨陆百🧧: 90oo+'));
    expect(calls('deleteMessage')).toEqual([{ chat_id: GROUP, message_id: 11 }]);
    expect(calls('banChatMember')[0]).toMatchObject({ user_id: 55, revoke_messages: true });
    sent = [];
    status = 'administrator';
    await bot.handle(say('你好 everyone', { id: 1, first_name: 'Admin' }));
    expect(calls('deleteMessage')).toHaveLength(0);
    expect(calls('banChatMember')).toHaveLength(0);
  });

  it('does nothing in other groups', async () => {
    await bot.handle(join(-999));
    await bot.handle(say('日簨陆百🧧', newbie, -999));
    expect(sent).toHaveLength(0);
  });
});
