const { Clinic, User, Doctor, Patient, Appointment, ClinicApplication, sequelize } = require('../models');
const { Op } = require('sequelize');
const { generateTempPassword, PASSWORD_RULE, PASSWORD_MESSAGE } = require('../utils/password');
const { createStaff, removeStaff } = require('../utils/staff');
const { STAFF_ROLES } = require('../validations/userValidation');

const ASSIGNABLE_ROLES = ['owner', ...STAFF_ROLES];
const APPLICATION_STATUSES = ClinicApplication.rawAttributes.status.values;
const CLINIC_STATUSES = Clinic.rawAttributes.status.values;
const PLANS = Clinic.rawAttributes.subscriptionPlan.values;
const LOGIN_URL = `${(process.env.CLIENT_URL || 'https://dentuz.vercel.app').replace(/\/$/, '')}/login`;
const badRequest = (res, message) => res.status(400).json({ success: false, message });

/**
 * SuperAdmin platforma statistikasi
 */
exports.getStats = async (req, res) => {
  try {
    const [
      totalClinics,
      activeClinics,
      totalApplications,
      newApplications,
      totalDoctors,
      totalPatients,
    ] = await Promise.all([
      Clinic.count(),
      Clinic.count({ where: { status: 'active' } }),
      ClinicApplication.count(),
      ClinicApplication.count({ where: { status: 'new' } }),
      Doctor.count(),
      Patient.count(),
    ]);

    // Taxminiy oylik tushum (MRR hisobi)
    const clinics = await Clinic.findAll({ attributes: ['subscriptionPlan', 'status'] });
    const planPrices = { starter: 350000, pro: 750000, enterprise: 1500000, free: 0 };
    const estimatedMRR = clinics.reduce((sum, c) => {
      if (c.status === 'active') {
        return sum + (planPrices[c.subscriptionPlan] || 0);
      }
      return sum;
    }, 0);

    res.status(200).json({
      success: true,
      data: {
        totalClinics,
        activeClinics,
        totalApplications,
        newApplications,
        totalDoctors,
        totalPatients,
        estimatedMRR,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Tushgan barcha arizalar (Inquiries / Leads)
 */
exports.getApplications = async (req, res) => {
  try {
    const { status, search } = req.query;
    const where = {};
    if (status) where.status = status;

    let applications = await ClinicApplication.findAll({
      where,
      order: [['createdAt', 'DESC']],
    });

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      applications = applications.filter(
        (a) =>
          (a.name && a.name.toLowerCase().includes(q)) ||
          (a.clinicName && a.clinicName.toLowerCase().includes(q)) ||
          (a.phone && a.phone.includes(q))
      );
    }

    res.status(200).json({
      success: true,
      count: applications.length,
      data: applications,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Ariza holatini yangilash (new, contacted, approved, rejected)
 */
exports.updateApplicationStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!APPLICATION_STATUSES.includes(status)) return badRequest(res, "Ariza holati noto'g'ri");
    const application = await ClinicApplication.findByPk(req.params.id);
    if (!application) {
      return res.status(404).json({ success: false, message: 'Ariza topilmadi' });
    }

    await application.update({ status });
    res.status(200).json({
      success: true,
      message: 'Ariza holati yangilandi',
      data: application,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Arizani o'chirish
 */
exports.deleteApplication = async (req, res) => {
  try {
    const application = await ClinicApplication.findByPk(req.params.id);
    if (!application) {
      return res.status(404).json({ success: false, message: 'Ariza topilmadi' });
    }

    await application.destroy();
    res.status(200).json({
      success: true,
      message: 'Ariza tizimdan o\'chirildi',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Barcha ro'yxatdan o'tgan klinikalar va ularning holati
 */
exports.getClinics = async (req, res) => {
  try {
    const { search, status } = req.query;
    let where = {};

    if (status) {
      where.status = status;
    }

    if (search && search.trim()) {
      const q = search.trim();
      where[Op.or] = [
        { name:  { [Op.iLike]: `%${q}%` } },
        { email: { [Op.iLike]: `%${q}%` } },
        { phone: { [Op.iLike]: `%${q}%` } },
        { address: { [Op.iLike]: `%${q}%` } },
      ];
    }

    const clinics = await Clinic.findAll({
      where,
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: User,
          as: 'users',
          attributes: ['id', 'name', 'email', 'role', 'phone'],
        },
      ],
    });

    // N+1 Query Fix: 3 bulk aggregate queries with GROUP BY instead of loop queries
    const clinicIds = clinics.map((c) => c.id);

    const [doctorCounts, staffCounts, patientCounts] = await Promise.all([
      Doctor.findAll({
        attributes: ['clinicId', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
        where: { clinicId: clinicIds },
        group: ['clinicId'],
        raw: true,
      }),
      User.findAll({
        attributes: ['clinicId', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
        where: { clinicId: clinicIds },
        group: ['clinicId'],
        raw: true,
      }),
      Patient.findAll({
        attributes: ['clinicId', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
        where: { clinicId: clinicIds },
        group: ['clinicId'],
        raw: true,
      }),
    ]);

    const doctorMap = Object.fromEntries(doctorCounts.map((r) => [r.clinicId, parseInt(r.count, 10)]));
    const staffMap = Object.fromEntries(staffCounts.map((r) => [r.clinicId, parseInt(r.count, 10)]));
    const patientMap = Object.fromEntries(patientCounts.map((r) => [r.clinicId, parseInt(r.count, 10)]));

    const enrichedClinics = clinics.map((c) => {
      const owner = c.users && c.users.find((u) => u.role === 'owner');
      return {
        ...c.toJSON(),
        owner: owner || null,
        doctorsCount: doctorMap[c.id] || 0,
        staffCount: staffMap[c.id] || 0,
        patientsCount: patientMap[c.id] || 0,
      };
    });

    res.status(200).json({
      success: true,
      count: enrichedClinics.length,
      data: enrichedClinics,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Onboard Clinic: Arizani tasdiqlab, 1 bosishda yangi Klinika va unga Owner (Admin) yaratish
 */
exports.onboardClinic = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const {
      applicationId,
      name,
      ownerName,
      email,
      phone,
      chairsCount = 1,
      subscriptionPlan = 'pro',
      address = '',
      password,
    } = req.body;

    if (!name || !ownerName || !email || !phone) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'Klinika nomi, egasining ismi, email va telefon majburiy!',
      });
    }

    if (!PLANS.includes(subscriptionPlan)) {
      await transaction.rollback();
      return badRequest(res, "Tarif noto'g'ri");
    }
    if (password && password.trim() && !PASSWORD_RULE.test(password.trim())) {
      await transaction.rollback();
      return badRequest(res, PASSWORD_MESSAGE);
    }

    // Email band emasligini tekshirish
    const existingUser = await User.findOne({ where: { email: email.trim().toLowerCase() } });
    if (existingUser) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: `Ushbu email (${email}) allaqachon boshqa foydalanuvchiga biriktirilgan.`,
      });
    }

    // Parol tayyorlash (agar kiritilmagan bo'lsa, xavfsiz avtomatik parol beriladi)
    const plainPassword = password && password.trim() ? password.trim() : generateTempPassword();

    // Litsenziya muddatini hisoblash (odatiy holatda 1 oy yoki 1 yil)
    const expiresAt = new Date();
    expiresAt.setMonth(expiresAt.getMonth() + 1); // 1 oylik faol litsenziya

    let parsedChairs = 1;
    if (typeof chairsCount === 'number') {
      parsedChairs = chairsCount;
    } else if (typeof chairsCount === 'string') {
      const trimmed = chairsCount.trim();
      if (trimmed === '1-3' || trimmed === '1 - 3' || trimmed.includes('1-3')) parsedChairs = 3;
      else if (trimmed === '4-6' || trimmed === '4 - 6' || trimmed.includes('4-6')) parsedChairs = 5;
      else if (trimmed.startsWith('7')) parsedChairs = 7;
      else {
        const matches = trimmed.match(/\d+/g);
        if (matches && matches.length > 0) {
          parsedChairs = Math.max(...matches.map(n => parseInt(n, 10)));
        }
      }
    }
    if (!parsedChairs || parsedChairs < 1) parsedChairs = 1;

    // 1. Klinikani yaratish
    const clinic = await Clinic.create(
      {
        name: name.trim(),
        address: address ? address.trim() : 'Toshkent shahri',
        phone: phone.trim(),
        workingHours: '09:00 - 19:00',
        subscriptionPlan,
        status: 'active',
        subscriptionExpiresAt: expiresAt,
        chairsCount: parsedChairs,
        ownerName: ownerName.trim(),
        email: email.trim().toLowerCase(),
      },
      { transaction }
    );

    // 2. Klinika egasini (Owner akkaunti) yaratish
    const owner = await User.create(
      {
        name: ownerName.trim(),
        shortName: `Dr. ${ownerName.trim().split(' ')[0]}`,
        title: 'Klinika Rahbari • Bosh Shifokor',
        email: email.trim().toLowerCase(),
        password: plainPassword,
        mustChangePassword: true,
        role: 'owner',
        phone: phone.trim(),
        clinicId: clinic.id,
      },
      { transaction }
    );

    // 3. Shifokor sifatida ham ro'yxatdan o'tkazish
    await Doctor.create(
      {
        userId: owner.id,
        clinicId: clinic.id,
        specialization: 'Stomatolog-Terapevt',
        cabinetNumber: '1',
      },
      { transaction }
    );

    // 4. Agar ariza orqali yaratilgan bo'lsa, arizani "approved" qilish
    if (applicationId) {
      const app = await ClinicApplication.findByPk(applicationId, { transaction });
      if (app) {
        await app.update({ status: 'approved' }, { transaction });
      }
    }

    await transaction.commit();

    // 5. Mijozga yuborish uchun tayyor bildirishnoma matni
    const notificationText = 
`Assalomu alaykum, hurmatli ${ownerName}!

DentUz klinika boshqaruv tizimidagi yangi profilingiz muvaffaqiyatli faollashtirildi! 🎉

🏥 Klinika: ${name}
📦 Tarif: ${subscriptionPlan.toUpperCase()}
👤 Login (Email): ${email}
🔑 Parol: ${plainPassword}
🌐 Kirish manzili: ${LOGIN_URL}

Birinchi kirishda parolingizni yangilaysiz, so'ng shifokorlaringizni qo'shishingiz mumkin.`;

    res.status(201).json({
      success: true,
      message: 'Klinika va boshqaruvchi (Owner) akkaunti muvaffaqiyatli yaratildi!',
      data: {
        clinic,
        owner: {
          id: owner.id,
          name: owner.name,
          email: owner.email,
          role: owner.role,
        },
        credentials: {
          email,
          plainPassword,
        },
        notificationText,
      },
    });
  } catch (err) {
    await transaction.rollback();
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Klinika holatini o'zgartirish (Faollashtirish / Bloklash)
 */
exports.updateClinicStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!CLINIC_STATUSES.includes(status)) return badRequest(res, "Klinika holati noto'g'ri");
    const clinic = await Clinic.findByPk(req.params.id);
    if (!clinic) {
      return res.status(404).json({ success: false, message: 'Klinika topilmadi' });
    }

    await clinic.update({ status });
    res.status(200).json({
      success: true,
      message: `Klinika holati muvaffaqiyatli yangilandi: ${status}`,
      data: clinic,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Klinika tarifini yangilash
 */
exports.updateClinicPlan = async (req, res) => {
  try {
    const { subscriptionPlan, additionalMonths = 1 } = req.body;
    if (subscriptionPlan && !PLANS.includes(subscriptionPlan)) return badRequest(res, "Tarif noto'g'ri");
    const clinic = await Clinic.findByPk(req.params.id);
    if (!clinic) {
      return res.status(404).json({ success: false, message: 'Klinika topilmadi' });
    }

    const monthsToAdd = Math.max(1, parseInt(additionalMonths, 10) || 1);
    const currentExpire = clinic.subscriptionExpiresAt ? new Date(clinic.subscriptionExpiresAt) : new Date();
    const baseDate = currentExpire > new Date() ? currentExpire : new Date();
    baseDate.setMonth(baseDate.getMonth() + monthsToAdd);

    await clinic.update({
      subscriptionPlan: subscriptionPlan || clinic.subscriptionPlan,
      subscriptionExpiresAt: baseDate,
      status: 'active',
    });

    res.status(200).json({
      success: true,
      message: `Klinika obunasi muvaffaqiyatli ${monthsToAdd} oyga uzaytirildi (Yangi muddat: ${baseDate.toISOString().split('T')[0]})`,
      data: clinic,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Barcha foydalanuvchilar va ularning huquqlarini olish (RBAC / Access Control)
 */
exports.getUsers = async (req, res) => {
  try {
    const { role, clinicId, search } = req.query;
    const where = {};
    if (role && role !== 'all') where.role = role;
    if (clinicId && clinicId !== 'all') where.clinicId = clinicId;

    let users = await User.findAll({
      where,
      order: [['createdAt', 'DESC']],
      include: [
        { model: Clinic, as: 'clinic', attributes: ['id', 'name'] },
        { model: Doctor, as: 'doctorProfile', attributes: ['id', 'specialization', 'cabinetNumber'] },
      ],
      attributes: ['id', 'name', 'username', 'shortName', 'title', 'email', 'role', 'phone', 'isActive', 'clinicId', 'createdAt'],
    });

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      users = users.filter(
        (u) =>
          (u.name && u.name.toLowerCase().includes(q)) ||
          (u.email && u.email.toLowerCase().includes(q)) ||
          (u.username && u.username.toLowerCase().includes(q)) ||
          (u.phone && u.phone.includes(q))
      );
    }

    res.status(200).json({
      success: true,
      count: users.length,
      data: users,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Yangi foydalanuvchi / xodim yaratish
 */
exports.createUser = async (req, res) => {
  try {
    const { name, username, email, password, role = 'receptionist', clinicId, phone, title } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Ism, email va parol majburiy' });
    }

    if (!ASSIGNABLE_ROLES.includes(role)) return badRequest(res, "Rol noto'g'ri");
    if (!PASSWORD_RULE.test(password.trim())) return badRequest(res, PASSWORD_MESSAGE);
    if (!clinicId || !(await Clinic.findByPk(clinicId))) return badRequest(res, 'Klinikani tanlang');

    const { user } = await createStaff(
      { clinicId, body: { name: name.trim(), username, email, password: password.trim(), role, phone: phone || null, title: title || null } },
      { allowOwner: true, mustChangePassword: true }
    );

    res.status(201).json({
      success: true,
      message: 'Foydalanuvchi muvaffaqiyatli yaratildi',
      data: user,
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message });
  }
};

/**
 * Foydalanuvchi holatini o'zgartirish (Bloklash / Faollashtirish)
 */
exports.updateUserStatus = async (req, res) => {
  try {
    const { isActive } = req.body;
    const user = await User.findByPk(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Foydalanuvchi topilmadi' });
    }

    if (user.id === req.user.id) return badRequest(res, "O'z hisobingizni bloklay olmaysiz");
    await user.update({ isActive: Boolean(isActive), ...(!isActive && { refreshToken: null }) });
    res.status(200).json({
      success: true,
      message: `Foydalanuvchi holati yangilandi: ${isActive ? 'Faollashtirildi' : 'Bloklandi'}`,
      data: { id: user.id, isActive: user.isActive },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Foydalanuvchi rolini o'zgartirish (Ruxsatlarni boshqarish)
 */
exports.updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;
    const user = await User.findByPk(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Foydalanuvchi topilmadi' });
    }

    if (user.role === 'superadmin' || !ASSIGNABLE_ROLES.includes(role)) return badRequest(res, "Bu rolni o'zgartirib bo'lmaydi");
    await user.update({ role });
    res.status(200).json({
      success: true,
      message: `Foydalanuvchi roli muvaffaqiyatli yangilandi: ${role}`,
      data: user,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Foydalanuvchi parolini yangilash (Parolni tiklash)
 */
exports.updateUserPassword = async (req, res) => {
  try {
    const { password } = req.body;
    if (!password || !PASSWORD_RULE.test(password.trim())) return badRequest(res, PASSWORD_MESSAGE);

    const user = await User.findByPk(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Foydalanuvchi topilmadi' });
    }

    user.password = password.trim();
    user.refreshToken = null; // end open sessions
    if (user.id !== req.user.id) user.mustChangePassword = true;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Foydalanuvchi paroli muvaffaqiyatli yangilandi',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Foydalanuvchini o'chirish
 */
exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Foydalanuvchi topilmadi' });
    }

    if (user.role === 'superadmin') {
      return res.status(403).json({ success: false, message: 'SuperAdmin hisobini tizimdan o\'chirib bo\'lmaydi' });
    }

    await removeStaff(user);
    res.status(200).json({
      success: true,
      message: 'Foydalanuvchi tizimdan o\'chirildi',
    });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message });
  }
};
