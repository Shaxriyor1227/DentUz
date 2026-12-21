const { Appointment, Patient, Doctor, Clinic } = require('../models');
const { validateAppointment } = require('../validations/appointmentValidation');
const { Op } = require('sequelize');
const { getPagination, getPagingData } = require('../utils/pagination');
const { localDate } = require('../utils/period');
const { withTenantScope } = require('../utils/tenantScope');
const { assertSlotFree } = require('../utils/schedule');
const { notifyAppointmentCreated, notifyAppointmentUpdated } = require('../services/notificationService');

exports.createAppointment = async (req, res) => {
  const { error } = validateAppointment(req.body);
  if (error) return res.status(400).json({ success: false, message: error.details[0].message });

  try {
    const payload = { ...req.body };
    if (!payload.id) {
      payload.id = `apt-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    }

    // Always enforce tenant clinicId
    payload.clinicId = req.clinicId;

    // Check doctor belongs to this clinic
    let foundDoctor = null;
    if (payload.doctorId) {
      foundDoctor = await Doctor.findOne({
        where: withTenantScope(req, { id: payload.doctorId }),
      });
      if (!foundDoctor) {
        return res.status(404).json({ success: false, message: 'Shifokor topilmadi yoki ushbu klinikaga tegishli emas' });
      }
    }

    // Resolve or create Patient scoped to this clinic
    let patientId = payload.patientId;
    let foundPatient = null;
    if (patientId) {
      const possibleIds = [patientId, patientId.startsWith('P-') ? patientId.slice(2) : `P-${patientId}`];
      foundPatient = await Patient.findOne({
        where: withTenantScope(req, { id: { [Op.in]: possibleIds } }),
      });
      if (!foundPatient) {
        return res.status(404).json({ success: false, message: 'Bemor topilmadi yoki ushbu klinikaga tegishli emas' });
      }
      patientId = foundPatient.id;
    } else if (payload.patientName) {
      const namesakes = await Patient.findAll({
        where: withTenantScope(req, { name: payload.patientName.trim() }),
        order: [['createdAt', 'ASC'], ['id', 'ASC']],
      });
      // Namesakes are told apart by phone when one is given; only digits count, spacing varies
      const digits = (phone) => String(phone || '').replace(/\D/g, '').slice(-9);
      const wanted = digits(payload.patientPhone);
      foundPatient = (wanted ? namesakes.find((p) => digits(p.phone) === wanted) : namesakes[0]) || null;
      if (!foundPatient) {
        foundPatient = await Patient.create({
          id: `P-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`,
          name: payload.patientName.trim(),
          phone: payload.patientPhone || null,
          status: 'today',
          clinicId: req.clinicId,
        });
      }
      patientId = foundPatient.id;
    } else {
      return res.status(400).json({ success: false, message: 'Bemorni tanlang yoki ismini kiriting' });
    }

    payload.patientId = patientId;
    delete payload.patientPhone;
    delete payload.doctor;

    const appointment = await Appointment.sequelize.transaction(async (transaction) => {
      await assertSlotFree(Appointment, payload, transaction);
      return Appointment.create(payload, { transaction });
    });

    // Asynchronously trigger notification
    notifyAppointmentCreated(appointment, foundPatient, foundDoctor, req.clinicId).catch(() => {});

    res.status(201).json({ success: true, data: appointment });
  } catch (err) {
    if (err.status === 409) return res.status(409).json({ success: false, message: err.message });
    res.status(500).json({ success: false, message: err.errors ? err.errors.map(e => `${e.path}: ${e.message}`).join(', ') : err.message });
  }
};

exports.getAppointments = async (req, res) => {
  try {
    const { status, doctorId, patientId, date, dateFrom, dateTo, search, page, limit } = req.query;
    let where = {};
    const { limit: lim, offset } = getPagination(page, limit);

    if (status)    where.status    = status;
    if (doctorId)  where.doctorId  = doctorId;
    if (patientId) where.patientId = patientId;
    if (date) {
      where.date = date;
    } else if (dateFrom || dateTo) {
      where.date = { ...(dateFrom && { [Op.gte]: dateFrom }), ...(dateTo && { [Op.lte]: dateTo }) };
    }

    if (search && search.trim()) {
      const q = search.trim();
      where[Op.or] = [
        { patientName: { [Op.iLike]: `%${q}%` } },
        { procedure:   { [Op.iLike]: `%${q}%` } },
        { doctorName:  { [Op.iLike]: `%${q}%` } },
      ];
    }

    where = withTenantScope(req, where);

    const { count, rows } = await Appointment.findAndCountAll({
      where,
      distinct: true,
      include: [
        { model: Patient, as: 'patient', attributes: ['id', 'name', 'phone', 'avatarUrl'] },
        { model: Doctor,  as: 'doctor',  attributes: ['id', 'userId', 'specialization', 'cabinetNumber'] },
      ],
      order: [['date', 'ASC'], ['time', 'ASC'], ['id', 'ASC']],
      limit: lim,
      offset,
    });

    const paging = getPagingData({ count, rows }, page, lim);
    res.status(200).json({
      success: true,
      ...paging,
      data: rows,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getTodayAppointments = async (req, res) => {
  try {
    const today = localDate();
    const where = withTenantScope(req, { date: today });

    const appointments = await Appointment.findAll({
      where,
      include: [
        { model: Patient, as: 'patient' },
        { model: Doctor,  as: 'doctor'  },
      ],
      order: [['time', 'ASC']],
    });
    res.status(200).json({ success: true, data: appointments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getAppointmentById = async (req, res) => {
  try {
    const appointment = await Appointment.findOne({
      where: withTenantScope(req, { id: req.params.id }),
      include: [
        { model: Patient, as: 'patient' },
        { model: Doctor,  as: 'doctor'  },
        { model: Clinic,  as: 'clinic'  },
      ],
    });
    if (!appointment) return res.status(404).json({ success: false, message: 'Qabulxona topilmadi' });
    res.status(200).json({ success: true, data: appointment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateAppointment = async (req, res) => {
  const { error } = validateAppointment(req.body);
  if (error) return res.status(400).json({ success: false, message: error.details[0].message });

  try {
    const appointment = await Appointment.findOne({
      where: withTenantScope(req, { id: req.params.id }),
    });
    if (!appointment) return res.status(404).json({ success: false, message: 'Qabulxona topilmadi' });

    const prevDate = appointment.date;
    const prevTime = appointment.time;
    const prevStatus = appointment.status;

    const { id, clinicId, ...changes } = req.body;
    if (changes.doctorId && !(await Doctor.findOne({ where: withTenantScope(req, { id: changes.doctorId }) }))) {
      return res.status(404).json({ success: false, message: 'Shifokor topilmadi yoki ushbu klinikaga tegishli emas' });
    }
    if (changes.patientId && !(await Patient.findOne({ where: withTenantScope(req, { id: changes.patientId }) }))) {
      return res.status(404).json({ success: false, message: 'Bemor topilmadi yoki ushbu klinikaga tegishli emas' });
    }

    const before = appointment.toJSON();
    const after = { ...before, ...changes };
    const takesNewSlot =
      ['date', 'time', 'doctorId', 'chair', 'duration'].some((key) => String(after[key] ?? '') !== String(before[key] ?? '')) ||
      (before.status === 'cancelled' && after.status !== 'cancelled');

    await Appointment.sequelize.transaction(async (transaction) => {
      if (takesNewSlot) await assertSlotFree(Appointment, after, transaction);
      const rescheduled = ['date', 'time'].some((key) => String(after[key] ?? '') !== String(before[key] ?? ''));
      await appointment.update(rescheduled ? { ...changes, reminderSentAt: null } : changes, { transaction });
    });

    // If date, time, or status changed, notify clinic
    const isRescheduled = (req.body.date && req.body.date !== prevDate) || (req.body.time && req.body.time !== prevTime);
    const isStatusChanged = req.body.status && req.body.status !== prevStatus;

    if (isRescheduled || isStatusChanged) {
      let statusDesc = '';
      if (isRescheduled) {
        statusDesc = `qabul vaqti ${appointment.date} soat ${appointment.time || ''} ga ko'chirildi`;
      } else if (req.body.status === 'cancelled') {
        statusDesc = 'qabuli bekor qilindi';
      } else if (req.body.status === 'completed') {
        statusDesc = 'muolajasi yakunlandi';
      } else {
        statusDesc = `holati "${req.body.status}" ga o'zgartirildi`;
      }

      const patient = await Patient.findOne({ where: withTenantScope(req, { id: appointment.patientId }) });
      notifyAppointmentUpdated(appointment, patient, statusDesc, req.clinicId).catch(() => {});
    }

    res.status(200).json({ success: true, data: appointment });
  } catch (err) {
    res.status(err.status === 409 ? 409 : 500).json({ success: false, message: err.message });
  }
};

exports.deleteAppointment = async (req, res) => {
  try {
    const appointment = await Appointment.findOne({
      where: withTenantScope(req, { id: req.params.id }),
    });
    if (!appointment) return res.status(404).json({ success: false, message: 'Qabulxona topilmadi' });

    const data = appointment.toJSON();
    await appointment.destroy();
    res.status(200).json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.searchAppointment = async (req, res) => {
  try {
    const { query } = req.query;
    if (!query) return res.status(400).json({ success: false, message: 'Qidiruv so\'zi kiritilmadi' });

    let where = {
      [Op.or]: [
        { patientName: { [Op.iLike]: `%${query}%` } },
        { procedure:   { [Op.iLike]: `%${query}%` } },
        { doctorName:  { [Op.iLike]: `%${query}%` } },
      ],
    };
    where = withTenantScope(req, where);

    const appointments = await Appointment.findAll({
      where,
      include: [
        { model: Patient, as: 'patient' },
        { model: Doctor,  as: 'doctor'  },
      ],
      limit: 50,
    });

    res.status(200).json({ success: true, data: appointments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
