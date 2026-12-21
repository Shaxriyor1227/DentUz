const MENU_ACTIONS = {
  appointments: { label: '📅 Qabullarim', command: '/qabullar' },
  clinic: { label: '🏥 Klinikam', command: '/klinika' },
  booking: { label: '📝 Qabulga yozilish', command: '/yozilish' },
  payments: { label: "💳 To'lovlarim", command: '/tolov' },
  reminders: { label: '🔔 Eslatmalar', command: '/eslatma' },
  help: { label: 'ℹ️ Yordam', command: '/yordam' },
};

/** Maps a button label or command ("/qabullar", "/qabullar@bot") to a menu action, or null. */
function menuActionOf(text) {
  const command = text.startsWith('/') ? text.split(/[\s@]/)[0].toLowerCase() : null;
  if (command === '/menu') return 'menu';
  const entry = Object.entries(MENU_ACTIONS).find(([, a]) => a.label === text || (command && a.command === command));
  return entry ? entry[0] : null;
}

const L = (action) => MENU_ACTIONS[action].label;

/** Persistent reply keyboard for linked patients. */
const patientMenuKeyboard = () => ({
  keyboard: [
    [{ text: L('appointments') }, { text: L('clinic') }],
    [{ text: L('booking') }, { text: L('payments') }],
    [{ text: L('reminders') }, { text: L('help') }],
  ],
  resize_keyboard: true,
  is_persistent: true,
});

/** Inline buttons under an appointment message (list and reminder). */
const appointmentButtons = (appointmentId) => ({
  inline_keyboard: [[
    { text: '✅ Kelaman', callback_data: `apt_ok:${appointmentId}` },
    { text: '❌ Bekor qilish', callback_data: `apt_no:${appointmentId}` },
  ]],
});

const bookingButton = () => ({ inline_keyboard: [[{ text: L('booking'), callback_data: 'book_start' }]] });

module.exports = { menuActionOf, patientMenuKeyboard, appointmentButtons, bookingButton };
