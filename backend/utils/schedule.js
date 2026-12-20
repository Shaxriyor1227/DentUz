const { Op } = require('sequelize');

const toMinutes = (time) => {
  const [h, m] = String(time).split(':').map(Number);
  return h * 60 + (m || 0);
};

/**
 * Refuses a slot in which the doctor or the chair is already busy.
 * Must run inside the transaction that writes the appointment: the lock makes
 * two simultaneous bookings of one clinic wait for each other.
 */
async function assertSlotFree(Appointment, slot, transaction) {
  const { id, clinicId, doctorId, chair, date, time, status } = slot;
  if (status === 'cancelled' || (!doctorId && !chair)) return;

  await Appointment.sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:key))', {
    replacements: { key: `appointments:${clinicId}` },
    transaction,
  });

  const sameDay = await Appointment.findAll({
    where: {
      clinicId,
      date,
      status: { [Op.ne]: 'cancelled' },
      ...(id && { id: { [Op.ne]: id } }),
      [Op.or]: [...(doctorId ? [{ doctorId }] : []), ...(chair ? [{ chair }] : [])],
    },
    transaction,
  });

  const start = toMinutes(time);
  const end = start + Number(slot.duration || 30);
  const busy = sameDay.find((a) => {
    const from = toMinutes(a.time);
    return from < end && start < from + Number(a.duration || 30);
  });
  if (!busy) return;

  const who = doctorId && busy.doctorId === doctorId ? 'Shifokor' : `${chair}-kreslo`;
  throw Object.assign(
    new Error(`${who} bu vaqtda band: ${busy.time}, ${busy.duration} daqiqa. Boshqa vaqtni tanlang.`),
    { status: 409 }
  );
}

module.exports = { assertSlotFree };
