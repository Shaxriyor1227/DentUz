const crypto = require('crypto');

/** Temporary password: 14 characters, always with an upper-case letter, a lower-case letter and a digit. */
function generateTempPassword(length = 14) {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789'];
  const all = `${sets.join('')}!@#$%`;
  const pick = (chars) => chars[crypto.randomInt(chars.length)];
  const chars = [...sets.map(pick), ...Array.from({ length: length - sets.length }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
const PASSWORD_MESSAGE = "Parol kamida 8 ta belgidan iborat bo'lishi, harf va raqamni o'z ichiga olishi shart";

module.exports = { generateTempPassword, PASSWORD_RULE, PASSWORD_MESSAGE };
