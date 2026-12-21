const https = require('https');

/** Escapes text before it goes into a parse_mode: 'HTML' message. */
const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

const sendTelegramMessage = async (text, customChatId = null) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = customChatId || process.env.TELEGRAM_ADMIN_CHAT_ID;

  if (!token) {
    console.warn('TELEGRAM_BOT_TOKEN sozlanmagan');
    return false;
  }

  // Never guess the recipient: messages carry applicants' phone numbers.
  if (!chatId) {
    console.warn('Telegram Chat ID topilmadi. TELEGRAM_ADMIN_CHAT_ID ni sozlang.');
    return false;
  }

  return new Promise((resolve) => {
    const payload = JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML'
    });

    const options = {
      hostname: 'api.telegram.org',
      port: 443,
      path: `/bot${token}/sendMessage`,
      method: 'POST',
      family: 4,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    };

    let timer = null;
    const req = https.request(options, (res) => {
      let responseBody = '';
      res.on('data', chunk => responseBody += chunk);
      res.on('end', () => {
        if (timer) clearTimeout(timer);
        try {
          const json = JSON.parse(responseBody);
          resolve(!!json.ok);
        } catch {
          resolve(false);
        }
      });
    });

    timer = setTimeout(() => {
      try { req.destroy(new Error('Telegram request timeout')); } catch {}
      resolve(false);
    }, 10000);

    req.on('error', (err) => {
      if (timer) clearTimeout(timer);
      console.error('Telegram xabar yuborishda xato:', err.message);
      resolve(false);
    });

    req.write(payload);
    req.end();
  });
};

module.exports = { sendTelegramMessage, escapeHtml };
