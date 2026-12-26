import { prisma } from '../prisma';

async function getTelegramConfig(): Promise<{ token: string; chatId: string } | null> {
  const settings = await prisma.systemSetting.findMany({
    where: { key: { in: ['telegram_bot_token', 'telegram_chat_id'] } },
  });

  const map = new Map(settings.map((s) => [s.key, s.value]));
  const token = map.get('telegram_bot_token') || process.env.TELEGRAM_BOT_TOKEN || '';
  const chatId = map.get('telegram_chat_id') || process.env.TELEGRAM_CHAT_ID || '';

  if (!token.trim() || !chatId.trim()) {
    return null;
  }
  return { token: token.trim(), chatId: chatId.trim() };
}

export async function sendTelegramMessage(text: string): Promise<{ ok: boolean; error?: string }> {
  const config = await getTelegramConfig();
  if (!config) {
    return { ok: false, error: 'Telegram not configured' };
  }

  try {
    const url = `https://api.telegram.org/bot${config.token}/sendMessage`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: config.chatId,
        text,
        parse_mode: 'HTML',
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      console.error('Telegram API error:', body);
      return { ok: false, error: body };
    }
    return { ok: true };
  } catch (err) {
    console.error('Failed to send Telegram message:', err);
    return { ok: false, error: String(err) };
  }
}
