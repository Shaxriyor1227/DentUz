const { randomInt } = require('crypto');

/** Short, human-readable patient id such as P-123456. */
const generatePatientId = () => `P-${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 90)}`;

/** Random id for bulk inserts, where the time-based id would repeat within the same millisecond. */
const generateBulkPatientId = () => `P-${randomInt(100000, 1000000)}`;

module.exports = { generatePatientId, generateBulkPatientId };
