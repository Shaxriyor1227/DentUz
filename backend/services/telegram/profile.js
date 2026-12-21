const COMMANDS = [
  { command: 'start', description: 'Botni boshlash' },
  { command: 'qabullar', description: 'Yaqin qabullarim' },
  { command: 'klinika', description: 'Klinika manzili va telefoni' },
  { command: 'yozilish', description: "Qabulga yozilish so'rovi" },
  { command: 'tolov', description: "Qarzdorlik va to'lovlar" },
  { command: 'eslatma', description: 'Eslatmalar sozlamasi' },
  { command: 'yordam', description: 'Yordam' },
  { command: 'stop', description: "Eslatmalarni o'chirish" },
];

const DESCRIPTION = "DentUz — stomatologiya klinikalari uchun bot. Bemorlar: qabul eslatmalari, qabullarni ko'rish va bekor qilish. Klinika egalari: bepul demo so'rash.";
const SHORT_DESCRIPTION = "DentUz: qabul eslatmalari va klinikalar uchun demo so'rov.";

/** Publishes the commands menu and profile texts; failures are ignored because they are cosmetic. */
async function setupBotProfile(api) {
  await Promise.allSettled([
    api('setMyCommands', { commands: COMMANDS }),
    api('setMyDescription', { description: DESCRIPTION }),
    api('setMyShortDescription', { short_description: SHORT_DESCRIPTION }),
  ]);
}

module.exports = { setupBotProfile };
