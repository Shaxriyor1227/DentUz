const crypto = require('crypto');

/** Url-safe random code that identifies a clinic in its Telegram sign-up link. */
const generateClinicCode = () => crypto.randomBytes(8).toString('base64url').slice(0, 10);

module.exports = { generateClinicCode };
