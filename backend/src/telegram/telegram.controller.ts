import { BadRequestException, Body, Controller, ForbiddenException, Get, Headers, HttpCode, Logger, NotFoundException, Post } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { TelegramService, type TgUpdate } from './telegram.service.js';

/** Constant-time compare that never short-circuits on length, and always fails when the expected secret is unset. */
const secretMatch = (given: string, expected: string): boolean => {
  if (!expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

@Controller('telegram')
export class TelegramController {
  private readonly logger = new Logger(TelegramController.name);

  constructor(private readonly telegram: TelegramService) {}

  /** GET /api/telegram/links — bot and community group links for the website footer. */
  @Get('links')
  links() {
    return this.telegram.links();
  }

  /** POST /api/telegram/webhook — called by Telegram for every message to the bot. */
  @Post('webhook')
  @HttpCode(200)
  async webhook(@Headers('x-telegram-bot-api-secret-token') secret: string | undefined, @Body() update: TgUpdate) {
    if (!this.telegram.enabled) throw new NotFoundException();
    const expected = Buffer.from(this.telegram.webhookSecret);
    const given = Buffer.from(secret ?? '');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new ForbiddenException();
    try {
      await this.telegram.handle(update);
    } catch (e) {
      // Answer 200 anyway, otherwise Telegram keeps re-sending the same update.
      this.logger.error(`Update ${update?.update_id}: ${(e as Error).message}`);
    }
    return { ok: true };
  }

  /**
   * POST /api/telegram/announce { key, text } — post a changelog/announcement to the community group.
   * Guarded by the ANNOUNCE_KEY secret so it can be called over plain HTTPS; the bot token stays on the server
   * and is never handled on a laptop. `text` is Telegram HTML (<b>, <i>, <a>…).
   */
  @Post('announce')
  @HttpCode(200)
  async announce(@Body() body: { key?: unknown; text?: unknown }) {
    if (!secretMatch(String(body?.key ?? ''), config.announceKey)) throw new ForbiddenException();
    const text = String(body?.text ?? '').trim();
    if (!text) throw new BadRequestException('text is required');
    if (text.length > 4096) throw new BadRequestException('text is too long (max 4096 characters)');
    const messageId = await this.telegram.announce(text);
    this.logger.log(`Announcement posted to the group (message ${messageId})`);
    return { ok: true, messageId };
  }
}
