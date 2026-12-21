/** Short, human-readable patient id such as P-123456. */
const generatePatientId = () => `P-${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 90)}`;

module.exports = { generatePatientId };
