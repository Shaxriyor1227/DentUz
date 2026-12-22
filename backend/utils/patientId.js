const { randomInt } = require('crypto');

// 8 random digits (90 million values): short enough to read aloud, wide enough that collisions stay rare.
const generatePatientId = () => `P-${randomInt(10000000, 100000000)}`;

module.exports = { generatePatientId };
