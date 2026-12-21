/**
 * Migration: 20261221_07_telegram_reminders
 * Adds the columns behind Telegram patient sign-up and appointment reminders.
 * Idempotent: safe to run multiple times.
 */
module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      ALTER TABLE clinics ADD COLUMN IF NOT EXISTS "telegramCode" VARCHAR(32);
      CREATE UNIQUE INDEX IF NOT EXISTS clinics_telegram_code_unique ON clinics ("telegramCode");
      ALTER TABLE patients ADD COLUMN IF NOT EXISTS "telegramChatId" VARCHAR(32);
      ALTER TABLE patients ADD COLUMN IF NOT EXISTS "telegramLinkedAt" TIMESTAMPTZ;
      CREATE INDEX IF NOT EXISTS patients_clinic_telegram_chat_idx ON patients ("clinicId", "telegramChatId");
      ALTER TABLE appointments ADD COLUMN IF NOT EXISTS "reminderSentAt" TIMESTAMPTZ;
    `);
  },

  down: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      ALTER TABLE appointments DROP COLUMN IF EXISTS "reminderSentAt";
      DROP INDEX IF EXISTS patients_clinic_telegram_chat_idx;
      ALTER TABLE patients DROP COLUMN IF EXISTS "telegramLinkedAt";
      ALTER TABLE patients DROP COLUMN IF EXISTS "telegramChatId";
      DROP INDEX IF EXISTS clinics_telegram_code_unique;
      ALTER TABLE clinics DROP COLUMN IF EXISTS "telegramCode";
    `);
  },
};
