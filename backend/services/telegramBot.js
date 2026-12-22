require('dotenv').config();
const https = require('https');
const { Op, literal } = require('sequelize');
const { Clinic, Patient, sequelize } = require('../models');
const { escapeHtml } = require('../utils/telegram');
const { generatePatientId } = require('../utils/patientId');
const { notifyPatientCreated } = require('../services/notificationService');
const PatientMenu = require('./telegram/patientMenu');
const { setupBotProfile } = require('./telegram/profile');
const { menuActionOf, patientMenuKeyboard } = require('./telegram/keyboards');
const CONTACTS = require('../config/contacts');

const SESSION_TTL_MS = 30 * 60 * 1000;
const SESSION_SWEEP_MS = 5 * 60 * 1000;
const SITE_URL = (process.env.CLIENT_URL || 'https://dentuz.vercel.app').replace(/\/$/, '');
const START_CLINIC_CODE = /^c_[A-Za-z0-9_-]{4,32}$/;
const lastNineDigits = (phone) => String(phone).replace(/\D/g, '').slice(-9);

class DentUzTelegramBot {
  constructor() {
    this.token = process.env.TELEGRAM_BOT_TOKEN;
    this.adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
    this.lastOffset = 0;
    this.isRunning = false;
    this.userSessions = new Map(); // chat_id -> { step, data, createdAt }
    this.sweepTimer = null;
    this.patient = new PatientMenu(this);
    this.username = null;
    this.usernameRetryAt = 0;
  }

  setSession(chatId, session) {
    this.userSessions.set(chatId, { ...session, createdAt: Date.now() });
  }

  // Abandoned flows expire so the map cannot grow without bound.
  getSession(chatId) {
    const session = this.userSessions.get(chatId);
    if (session && Date.now() - session.createdAt > SESSION_TTL_MS) {
      this.userSessions.delete(chatId);
      return undefined;
    }
    return session;
  }

  sweepExpired() {
    for (const chatId of [...this.userSessions.keys()]) this.getSession(chatId);
    this.patient.pruneBookingLog();
  }

  // Bot username for t.me links; cached after the first successful getMe.
  async getUsername() {
    if (process.env.BOT_ENABLED !== 'true') return null;
    // A failed lookup is retried after a minute so a Telegram outage doesn't stall every Settings load.
    if (!this.username && Date.now() >= this.usernameRetryAt) {
      const res = await this.api('getMe', {}, 5000);
      this.username = res?.ok ? res.result.username : null;
      if (!this.username) this.usernameRetryAt = Date.now() + 60000;
    }
    return this.username;
  }

  // Telegram API so'rov yuborish metodi (IPv4 + timeout himoyasi bilan)
  async api(method, params = {}, timeoutMs = 30000) {
    const token = this.token || process.env.TELEGRAM_BOT_TOKEN;
    if (!token) return null;

    return new Promise((resolve) => {
      const payload = JSON.stringify(params);
      const options = {
        hostname: 'api.telegram.org',
        port: 443,
        path: `/bot${token}/${method}`,
        method: 'POST',
        family: 4, // IPv4 afzal ko'riladi (Windows / ISP kechikishlarini oldini oladi)
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      };

      let timer = null;
      const req = https.request(options, (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          if (timer) clearTimeout(timer);
          try {
            const data = JSON.parse(body);
            resolve(data);
          } catch {
            resolve(null);
          }
        });
      });

      timer = setTimeout(() => {
        try {
          req.destroy(new Error('Telegram API timeout'));
        } catch {}
        resolve(null);
      }, timeoutMs);

      req.on('error', (err) => {
        if (timer) clearTimeout(timer);
        resolve(null);
      });

      req.write(payload);
      req.end();
    });
  }

  // Asosiy menyu klaviaturasi (Inline Buttons)
  getMainKeyboard() {
    return {
      inline_keyboard: [
        [
          { text: '🚀 Bepul demo so\'rash', callback_data: 'action_demo' },
          { text: '💼 Tariflar va narxlar', callback_data: 'action_pricing' }
        ],
        [
          { text: '✨ Imkoniyatlar', callback_data: 'action_features' },
          { text: '📞 Bog\'lanish', callback_data: 'action_contact' }
        ],
        [
          { text: '🌐 Rasmiy veb-sayt', url: SITE_URL }
        ]
      ]
    };
  }

  // Start xabari
  async sendWelcome(chatId, firstName = 'Hurmatli shifokor') {
    const text = 
`🦷 <b>Assalomu alaykum, ${escapeHtml(firstName)}!</b>

<b>DentUz — stomatologiya klinikasini boshqarish tizimi.</b>

Tizimda nimalar bor:
🔹 <b>Elektron Odontogramma:</b> 32 ta tish holatini interaktiv belgilash
🔹 <b>Qabullar jadvali:</b> Qabullarni kun, hafta va kreslolar bo‘yicha boshqarish
🔹 <b>Moliya:</b> To‘lovlarni (naqd, Payme, Click, Uzcard, Humo) qayd etish va kvitansiya chop etish
🔹 <b>Telegram eslatmalari:</b> Bemorlarga qabul oldidan avtomatik eslatma
🔹 <b>Alohida ma’lumotlar:</b> Har bir klinika faqat o‘z bemorlari va daromadlarini ko‘radi

<i>Quyidagi menyudan kerakli bo‘limni tanlang:</i>`;

    return this.api('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: this.getMainKeyboard()
    });
  }

  // Tariflar ma'lumoti
  async sendPricing(chatId) {
    const text = 
`💼 <b>DentUz tariflari:</b>

1️⃣ <b>STARTER (Kichik kabinetlar uchun)</b>
• 1-2 ta kreslo
• Bemorlar kartasi va to'liq tarix
• Baza va odontogramma
💰 <b>Narxi:</b> 350,000 so'm / oy

2️⃣ <b>PRO (Rivojlanayotgan klinikalar — Eng ommabop ⭐)</b>
• 3-6 ta kreslo
• Moliya bo'limi va kvitansiya chop etish
• Xodimlar va rollar
💰 <b>Narxi:</b> 750,000 so'm / oy

3️⃣ <b>ENTERPRISE (Ko'p tarmoqli va tarmoq klinikalar)</b>
• Katta klinikalar uchun alohida kelishuv
💰 <b>Narxi:</b> Shartnoma asosida

🎁 <i>Har qanday tarifni 14 kun bepul sinab ko'rish imkoniyati mavjud!</i>`;

    const keyboard = {
      inline_keyboard: [
        [{ text: '📝 Demo so\'rash', callback_data: 'action_demo' }],
        [{ text: '◀️ Asosiy menyu', callback_data: 'action_menu' }]
      ]
    };

    return this.api('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: keyboard
    });
  }

  // Tizim imkoniyatlari
  async sendFeatures(chatId) {
    const text = 
`✨ <b>DentUz imkoniyatlari:</b>

📋 <b>Bemorlar kartasi:</b>
• Tashxislar, muolajalar va rentgen fayllari
• Excel orqali bemorlarni yuklash va eksport qilish

🦷 <b>Odontogramma:</b>
• FDI tizimi bo'yicha 32 ta tish
• O'zgarishlar tarixi va davolash rejalari

📅 <b>Qabullar jadvali:</b>
• Kun, hafta va kreslolar bo'yicha
• Telegram orqali qabul eslatmalari

💳 <b>Moliya:</b>
• To'lovlarni qayd etish (naqd, Payme, Click, Uzcard, Humo)
• Termal va A4 kvitansiya chop etish

📦 <b>Ombor va xodimlar:</b>
• Ashyolar qoldig'i nazorati
• Rollar bo'yicha ruxsatlar`;

    const keyboard = {
      inline_keyboard: [
        [{ text: '🚀 Demo so\'rash', callback_data: 'action_demo' }],
        [{ text: '◀️ Asosiy menyu', callback_data: 'action_menu' }]
      ]
    };

    return this.api('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: keyboard
    });
  }

  // Aloqa ma'lumotlari
  async sendContact(chatId) {
    const text = 
`📞 <b>DentUz bilan bog'lanish</b>

📱 <b>Telefon:</b> ${CONTACTS.phone}
✈️ <b>Telegram:</b> @${CONTACTS.telegram}
✉️ <b>Email:</b> ${CONTACTS.email}
📍 <b>Manzil:</b> ${CONTACTS.address}
🌐 <b>Sayt:</b> ${SITE_URL}

Ariza qoldiring — siz bilan ko'rsatgan raqamingiz orqali bog'lanamiz.`;

    const keyboard = {
      inline_keyboard: [
        [{ text: '✍️ Ariza qoldirish', callback_data: 'action_demo' }],
        [{ text: '◀️ Asosiy menyu', callback_data: 'action_menu' }]
      ]
    };

    return this.api('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: keyboard
    });
  }

  // Demo arizasi bosqichi boshlanishi
  async startDemoFlow(chatId) {
    this.setSession(chatId, { step: 'ASK_CLINIC_NAME', data: {} });

    const text = 
`🚀 <b>DentUz platformasini bepul sinab ko‘rish uchun ariza:</b>

Iltimos, <b>klinikangiz nomini</b> yozib yuboring:
<i>(Masalan: "Grand Dental" yoki "Shifo Dent")</i>`;

    const keyboard = {
      inline_keyboard: [
        [{ text: '❌ Bekor qilish', callback_data: 'action_cancel' }]
      ]
    };

    return this.api('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: keyboard
    });
  }

  // Bemor klinikaning QR/havolasi orqali kirdi: telefon raqamini so'raymiz
  async startPatientSignup(chatId, code, firstName) {
    const clinic = await Clinic.unscoped().findOne({ where: { telegramCode: code.slice(2) }, attributes: ['id', 'name'] });
    if (!clinic) {
      await this.api('sendMessage', {
        chat_id: chatId,
        text: "⚠️ Havola eskirgan. Klinikadan yangi havola yoki QR-kod so'rang.",
      });
      return this.sendWelcome(chatId, firstName);
    }

    this.setSession(chatId, { step: 'PATIENT_CONTACT', clinicId: clinic.id });
    return this.askForContact(chatId, `🦷 <b>${escapeHtml(clinic.name)}</b> qabullari haqida eslatmalar olish uchun telefon raqamingizni ulashing.\n\nPastdagi tugmani bosing:`);
  }

  askForContact(chatId, text) {
    return this.api('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: {
        keyboard: [[{ text: '📱 Raqamni ulashish', request_contact: true }]],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    });
  }

  // Bemorning o'z raqami: shu raqamdagi barcha bemorlar (oila a'zolari) chatga ulanadi
  async handlePatientContact(chatId, msg, session) {
    const { contact, from } = msg;
    const digits = lastNineDigits(contact.phone_number);

    if (contact.user_id !== from?.id || digits.length < 9) {
      return this.askForContact(chatId, "⚠️ Iltimos, faqat o'zingizning raqamingizni pastdagi tugma orqali ulashing.");
    }

    const clinic = await Clinic.findByPk(session.clinicId, { attributes: ['id', 'name'] });
    this.userSessions.delete(chatId);
    if (!clinic) return this.sendWelcome(chatId, from.first_name);

    const link = { telegramChatId: String(chatId), telegramLinkedAt: new Date() };
    const matches = await Patient.findAll({
      where: {
        clinicId: clinic.id,
        [Op.and]: [literal(`right(regexp_replace("Patient"."phone", '\\D', '', 'g'), 9) = ${sequelize.escape(digits)}`)],
      },
      attributes: ['id'],
    });

    if (matches.length) {
      await Patient.update(link, { where: { id: matches.map((p) => p.id), clinicId: clinic.id } });
    } else {
      const name = [from.first_name, from.last_name].filter(Boolean).join(' ') || 'Telegram bemor';
      const fields = { name, phone: `+${String(contact.phone_number).replace(/\D/g, '')}`, clinicId: clinic.id, ...link };
      // Short ids can collide; one retry with a fresh id is enough in practice.
      const patient = await Patient.create({ id: generatePatientId(), ...fields }).catch((err) => {
        if (err.name !== 'SequelizeUniqueConstraintError') throw err;
        return Patient.create({ id: generatePatientId(), ...fields });
      });
      notifyPatientCreated(patient, clinic.id).catch(() => {});
    }

    return this.api('sendMessage', {
      chat_id: chatId,
      text: `✅ Siz <b>${escapeHtml(clinic.name)}</b> klinikasiga ulandingiz.\n\nQabulingizdan oldin (odatda bir kun oldin) shu yerda eslatma yuboramiz. Qabullar va boshqa bo'limlar pastdagi menyuda. Eslatmalarni o'chirish uchun /stop yozing.`,
      parse_mode: 'HTML',
      reply_markup: patientMenuKeyboard(),
    });
  }

  async handleStop(chatId) {
    await Patient.update(
      { telegramChatId: null, telegramLinkedAt: null },
      { where: { telegramChatId: String(chatId) } }
    );
    return this.api('sendMessage', {
      chat_id: chatId,
      text: "🔕 Eslatmalar o'chirildi. Qayta yoqish uchun klinikaning havolasi yoki QR-kodi orqali botga kiring.",
      reply_markup: { remove_keyboard: true },
    });
  }

  // Foydalanuvchi matn yozganda (Step-by-step flow)
  async handleUserText(chatId, text, user) {
    const session = this.getSession(chatId);
    if (!session) {
      return this.patient.handle(chatId, 'menu', user);
    }

    if (session.step === 'BOOKING_TEXT') {
      return this.patient.handleBookingText(chatId, text, session);
    }

    if (session.step === 'PATIENT_CONTACT') {
      return this.askForContact(chatId, "📱 Davom etish uchun pastdagi tugma orqali raqamingizni ulashing.");
    }

    if (session.step === 'ASK_CLINIC_NAME') {
      session.data.clinicName = text.trim();
      session.step = 'ASK_PHONE';

      return this.api('sendMessage', {
        chat_id: chatId,
        text: `👍 Ajoyib! Endi bog'lanish uchun <b>telefon raqamingizni</b> kiriting:\n<i>(Masalan: +998 90 123 45 67)</i>`,
        parse_mode: 'HTML'
      });
    }

    if (session.step === 'ASK_PHONE') {
      session.data.phone = text.trim();
      session.step = 'ASK_CHAIRS';

      const keyboard = {
        inline_keyboard: [
          [
            { text: '1 ta', callback_data: 'chairs_1' },
            { text: '2-3 ta', callback_data: 'chairs_2_3' }
          ],
          [
            { text: '4-6 ta', callback_data: 'chairs_4_6' },
            { text: '7+ ta', callback_data: 'chairs_7_plus' }
          ]
        ]
      };

      return this.api('sendMessage', {
        chat_id: chatId,
        text: `🪑 Klinikangizda nechta <b>stomatologik kreslo</b> mavjud?`,
        parse_mode: 'HTML',
        reply_markup: keyboard
      });
    }

    if (session.step === 'ASK_CHAIRS') {
      session.data.chairs = text.trim();
      await this.finishApplication(chatId, user);
    }
  }

  // Arizani yakunlash va adminga yuborish
  async finishApplication(chatId, user) {
    const session = this.getSession(chatId);
    if (!session) return;

    const { clinicName, phone, chairs } = session.data;
    this.userSessions.delete(chatId);

    // 1. Foydalanuvchiga tasdiq xabari
    const userSuccessText = 
`✅ <b>Arizangiz muvaffaqiyatli qabul qilindi!</b>

🏥 <b>Klinika:</b> ${escapeHtml(clinicName)}
📞 <b>Telefon:</b> ${escapeHtml(phone)}
🪑 <b>Kreslolar:</b> ${escapeHtml(chairs || '1-3 ta')}

Tez orada DentUz yetakchi mutaxassisi siz bilan bog'lanib, bepul sinov kabinetini taqdim etadi! Rahmat.`;

    await this.api('sendMessage', {
      chat_id: chatId,
      text: userSuccessText,
      parse_mode: 'HTML',
      reply_markup: this.getMainKeyboard()
    });

    // 2. Adminga xabar yuborish (admin sozlanmagan bo'lsa, o'tkazib yuboriladi)
    const adminId = this.adminChatId || process.env.TELEGRAM_ADMIN_CHAT_ID;
    if (!adminId) return;

    const now = new Date().toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent' });
    const adminAlertText = 
`⚡️ <b>YANGI TELEGRAM BOT ARIZASI!</b>

🏥 <b>Klinika nomi:</b> ${escapeHtml(clinicName)}
👤 <b>Foydalanuvchi:</b> ${escapeHtml(user.first_name)} ${escapeHtml(user.last_name)} (@${escapeHtml(user.username || 'noma\'lum')})
📞 <b>Telefon:</b> ${escapeHtml(phone)}
🪑 <b>Kreslolar soni:</b> ${escapeHtml(chairs || '1-3 ta')}
⏰ <b>Vaqt:</b> ${now}
🆔 <b>Chat ID:</b> <code>${chatId}</code>`;

    await this.api('sendMessage', {
      chat_id: adminId,
      text: adminAlertText,
      parse_mode: 'HTML'
    });
  }

  // Callback tugmachalarini boshqarish
  async handleCallbackQuery(cb) {
    if (!cb) return;
    const chatId = cb.message?.chat?.id || cb.from?.id;
    const data = cb.data;
    const user = cb.from || {};

    if (!chatId) return;

    // Patient data is keyed on chat id, so only one-to-one chats may use the bot (a group id would be shared by all members).
    if (cb.message?.chat?.type && cb.message.chat.type !== 'private') {
      if (cb.id) await this.api('answerCallbackQuery', { callback_query_id: cb.id });
      return;
    }

    // Patient callbacks answer the query themselves, because rejections carry a message.
    if (PatientMenu.owns(data)) {
      return this.patient.handleCallback(cb, chatId);
    }

    if (cb.id) {
      await this.api('answerCallbackQuery', { callback_query_id: cb.id });
    }

    if (data === 'action_menu') {
      return this.sendWelcome(chatId, user.first_name);
    }
    if (data === 'action_demo') {
      return this.startDemoFlow(chatId);
    }
    if (data === 'action_pricing') {
      return this.sendPricing(chatId);
    }
    if (data === 'action_features') {
      return this.sendFeatures(chatId);
    }
    if (data === 'action_contact') {
      return this.sendContact(chatId);
    }
    if (data === 'action_cancel') {
      this.userSessions.delete(chatId);
      return this.sendWelcome(chatId, user.first_name);
    }
    if (data && data.startsWith('chairs_')) {
      const chairsMap = {
        chairs_1: '1 ta',
        chairs_2_3: '2-3 ta',
        chairs_4_6: '4-6 ta',
        chairs_7_plus: '7+ ta'
      };
      const session = this.getSession(chatId);
      if (session) {
        session.data.chairs = chairsMap[data] || '2-3 ta';
        await this.finishApplication(chatId, user);
      }
    }
  }

  // Xabarlarni xavfsiz boshqarish
  async handleMessage(msg) {
    if (!msg || !msg.chat || msg.chat.type !== 'private') return;
    const chatId = msg.chat.id;
    const from = msg.from || {};
    const text = (msg.text || '').trim();

    if (text.startsWith('/start')) {
      this.userSessions.delete(chatId);
      const payload = text.split(/\s+/)[1];
      if (payload && START_CLINIC_CODE.test(payload)) {
        return this.startPatientSignup(chatId, payload, from.first_name);
      }
      return this.patient.handle(chatId, 'menu', from);
    }
    if (text.startsWith('/stop')) {
      return this.handleStop(chatId);
    }
    const action = menuActionOf(text);
    if (action) {
      return this.patient.handle(chatId, action, from);
    }
    if (text.startsWith('/demo')) {
      return this.startDemoFlow(chatId);
    }
    if (text.startsWith('/pricing') || text.startsWith('/tarif')) {
      return this.sendPricing(chatId);
    }
    if (text.startsWith('/contact') || text.startsWith('/aloqa')) {
      return this.sendContact(chatId);
    }
    if (text.startsWith('/help')) {
      return this.patient.handle(chatId, 'help', from);
    }

    // Telefon raqami kontakt shaklida yuborilgan bo'lsa
    if (msg.contact && msg.contact.phone_number) {
      const session = this.getSession(chatId);
      if (session?.step === 'PATIENT_CONTACT') {
        return this.handlePatientContact(chatId, msg, session);
      }
      return this.handleUserText(chatId, msg.contact.phone_number, from);
    }

    // Matnli xabar
    if (text) {
      return this.handleUserText(chatId, text, from);
    }

    // Har qanday boshqa format (rasm, stiker, ovozli xabar)
    const session = this.getSession(chatId);
    if (!session) {
      return this.patient.handle(chatId, 'menu', from);
    }
  }

  // Long Polling xizmati
  async startPolling() {
    if (this.isRunning) return;
    this.token = this.token || process.env.TELEGRAM_BOT_TOKEN;
    this.adminChatId = this.adminChatId || process.env.TELEGRAM_ADMIN_CHAT_ID;

    if (!this.token) {
      console.warn('⚠️ DentUz Telegram Bot: TELEGRAM_BOT_TOKEN sozlanmagan, bot ishga tushmadi.');
      return;
    }

    this.isRunning = true;
    console.log('🤖 DentUz Telegram Bot faollashtirildi (@dentuz_bot)...');
    setupBotProfile((method, params) => this.api(method, params));
    this.sweepTimer = setInterval(() => this.sweepExpired(), SESSION_SWEEP_MS);
    this.sweepTimer.unref();

    let consecutiveErrors = 0;

    const poll = async () => {
      if (!this.isRunning) return;

      let nextDelay = 1000;

      try {
        // 20s Telegram long-polling, 28s network socket timeout
        const res = await this.api('getUpdates', {
          offset: this.lastOffset + 1,
          timeout: 20
        }, 28000);

        if (res && res.ok && Array.isArray(res.result)) {
          consecutiveErrors = 0;
          for (const update of res.result) {
            this.lastOffset = update.update_id;

            try {
              if (update.callback_query) {
                await this.handleCallbackQuery(update.callback_query);
              } else if (update.message) {
                await this.handleMessage(update.message);
              }
            } catch (updateErr) {
              console.error('Telegram bot update xatosi:', updateErr.message);
              // Stop the button spinner even when the handler failed.
              if (update.callback_query?.id) {
                await this.api('answerCallbackQuery', { callback_query_id: update.callback_query.id });
              }
            }
          }
        } else if (res && !res.ok) {
          consecutiveErrors++;
          console.warn(`Telegram API bildirishnomasi [${res.error_code}]: ${res.description}`);

          if (res.error_code === 409) {
            // Parallel getUpdates ishlamoqda, 5 soniya kutish
            nextDelay = 5000;
          } else if (res.error_code === 429) {
            // Telegram rate limit
            const retryAfter = (res.parameters && res.parameters.retry_after) || 10;
            nextDelay = retryAfter * 1000;
          } else {
            nextDelay = Math.min(30000, 2000 * Math.pow(1.5, consecutiveErrors));
          }
        } else {
          // Tarmoq uzilishi yoki timeout (null)
          consecutiveErrors++;
          if (consecutiveErrors > 3) {
            nextDelay = Math.min(15000, 1000 * consecutiveErrors);
          }
        }
      } catch (err) {
        consecutiveErrors++;
        console.warn('Telegram bot polling tarmoq xatosi:', err.message);
        nextDelay = Math.min(15000, 2000 * consecutiveErrors);
      }

      if (this.isRunning) {
        setTimeout(poll, nextDelay);
      }
    };

    poll();
  }

  stopPolling() {
    this.isRunning = false;
    clearInterval(this.sweepTimer);
    console.log('🛑 DentUz Telegram Bot to\'xtatildi.');
  }
}

const botInstance = new DentUzTelegramBot();
module.exports = botInstance;
