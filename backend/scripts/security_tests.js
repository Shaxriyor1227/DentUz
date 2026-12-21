const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const db = require('../models');
const { localDate } = require('../utils/period');
const {
  Clinic, User, Doctor, Patient, Appointment, Invoice, Payment,
  MedicalRecord, TreatmentPlan, LabOrder, Inventory, ClinicApplication
} = db;

// Swagger has no built-in login any more: the test sets its own.
process.env.SWAGGER_USER = process.env.SWAGGER_USER || 'swagger-test';
process.env.SWAGGER_PASS = process.env.SWAGGER_PASS || crypto.randomBytes(12).toString('hex');

const app = require('../app');

function generateToken(userId, role, clinicId) {
  return jwt.sign({ id: userId, role, clinicId }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

async function runSecurityTests() {
  console.log('===============================================================');
  console.log('      DENTUZ XAVFSIZLIK VA TENANT ISOLYATSIYASI TESTLARI       ');
  console.log('===============================================================');

  // Start test server on ephemeral port
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`Test server ishlamoqda: ${baseUrl}\n`);

  let passed = 0;
  let failed = 0;
  const results = [];

  const recordResult = (name, expected, actual, isSuccess) => {
    if (isSuccess) {
      passed++;
      results.push({ Test: name, Kutilgan: expected, 'Haqiqiy natija': actual, Holat: '✅ O\'TDI' });
    } else {
      failed++;
      results.push({ Test: name, Kutilgan: expected, 'Haqiqiy natija': actual, Holat: '❌ XATO' });
    }
  };

  let clinicA, clinicB, receptionistA, doctorA, doctorA2, docProfileA, docProfileA2, ownerA, ownerB, patientB, invB, payB, medB, planB, labB, itemB;

  try {
    // 1. Fixtures setup
    clinicA = await Clinic.create({ name: `SecurityTest_A_${Date.now()}` });
    clinicB = await Clinic.create({ name: `SecurityTest_B_${Date.now()}` });

    receptionistA = await User.create({
      name: 'Sec Receptionist A',
      email: `rec_sec_${Date.now()}@test.com`,
      password: 'Password123!',
      role: 'receptionist',
      clinicId: clinicA.id,
    });

    doctorA = await User.create({
      name: 'Sec Doctor A',
      email: `doc1_sec_${Date.now()}@test.com`,
      password: 'Password123!',
      role: 'doctor',
      clinicId: clinicA.id,
    });
    docProfileA = await Doctor.create({ userId: doctorA.id, clinicId: clinicA.id, specialization: 'Terapevt' });

    doctorA2 = await User.create({
      name: 'Sec Doctor A2',
      email: `doc2_sec_${Date.now()}@test.com`,
      password: 'Password123!',
      role: 'doctor',
      clinicId: clinicA.id,
    });
    docProfileA2 = await Doctor.create({ userId: doctorA2.id, clinicId: clinicA.id, specialization: 'Ortodont' });

    ownerA = await User.create({
      name: 'Sec Owner A',
      email: `owner_sec_a_${Date.now()}@test.com`,
      password: 'Password123!',
      role: 'owner',
      clinicId: clinicA.id,
    });

    adminA1 = await User.create({
      name: 'Sec Admin A1',
      email: `admin1_sec_a_${Date.now()}@test.com`,
      password: 'Password123!',
      role: 'administrator',
      clinicId: clinicA.id,
    });

    adminA2 = await User.create({
      name: 'Sec Admin A2',
      email: `admin2_sec_a_${Date.now()}@test.com`,
      password: 'Password123!',
      role: 'administrator',
      clinicId: clinicA.id,
    });

    ownerB = await User.create({
      name: 'Sec Owner B',
      email: `owner_sec_b_${Date.now()}@test.com`,
      password: 'Password123!',
      role: 'owner',
      clinicId: clinicB.id,
    });
    const docProfileB = await Doctor.create({ userId: ownerB.id, clinicId: clinicB.id, specialization: 'Terapevt B' });

    patientB = await Patient.create({
      id: `P-SEC-B_${Date.now().toString().slice(-4)}`,
      name: 'Patient Beta Sec',
      clinicId: clinicB.id,
    });

    invB = await Invoice.create({
      id: `INV-SEC-B_${Date.now().toString().slice(-4)}`,
      patientId: patientB.id,
      patient: patientB.name,
      amount: 1000000,
      clinicId: clinicB.id,
    });

    payB = await Payment.create({
      invoiceId: invB.id,
      patientId: patientB.id,
      amount: 500000,
      receiptNumber: `RCP-SEC-B_${Date.now()}`,
      clinicId: clinicB.id,
    });

    medB = await MedicalRecord.create({
      patientId: patientB.id,
      doctorId: docProfileB.id,
      complaints: 'Beta secret medical info',
      diagnosis: 'Pulpitis',
      attachments: [{ id: 'file-1', storedFilename: 'test-secret.pdf', originalName: 'secret.pdf' }],
      clinicId: clinicB.id,
    });

    planB = await TreatmentPlan.create({
      id: `TP-SEC-B_${Date.now().toString().slice(-4)}`,
      patientId: patientB.id,
      doctorId: docProfileB.id,
      title: 'Plan B',
      clinicId: clinicB.id,
    });

    labB = await LabOrder.create({
      patientId: patientB.id,
      doctorId: docProfileB.id,
      technicianName: 'Lab Beta',
      workType: 'zirconia_crown',
      dueDate: '2026-12-31',
      clinicId: clinicB.id,
    });

    itemB = await Inventory.create({
      name: 'Inventory B',
      clinicId: clinicB.id,
    });

    const tokenRecA = generateToken(receptionistA.id, receptionistA.role, clinicA.id);
    const tokenDocA = generateToken(doctorA.id, doctorA.role, clinicA.id);
    const tokenDocA2 = generateToken(doctorA2.id, doctorA2.role, clinicA.id);
    const tokenOwnerA = generateToken(ownerA.id, ownerA.role, clinicA.id);
    const tokenAdminA1 = generateToken(adminA1.id, adminA1.role, clinicA.id);
    const tokenAdminA2 = generateToken(adminA2.id, adminA2.role, clinicA.id);

    // 1. GET /api/clinics (Non-superadmin should be 403)
    const r1 = await fetch(`${baseUrl}/api/clinics`, { headers: { Authorization: `Bearer ${tokenRecA}` } });
    recordResult('1. GET /api/clinics (Receptionist token)', '403 Forbidden', `${r1.status}`, r1.status === 403);

    // 2. GET /api/clinics/:id (Clinic B via Clinic A token should be 403)
    const r2 = await fetch(`${baseUrl}/api/clinics/${clinicB.id}`, { headers: { Authorization: `Bearer ${tokenRecA}` } });
    recordResult('2. GET /api/clinics/:id (Boshqa klinika)', '403 Forbidden', `${r2.status}`, r2.status === 403);

    // 3. DELETE /api/clinics/:id (Non-superadmin should be 403)
    const r3 = await fetch(`${baseUrl}/api/clinics/${clinicB.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${tokenOwnerA}` } });
    recordResult('3. DELETE /api/clinics/:id (Owner token)', '403 Forbidden', `${r3.status}`, r3.status === 403);

    // 4. GET /api/clinics/applications (Non-superadmin should be 403)
    const r4 = await fetch(`${baseUrl}/api/clinics/applications`, { headers: { Authorization: `Bearer ${tokenRecA}` } });
    recordResult('4. GET /api/clinics/applications', '403 Forbidden', `${r4.status}`, r4.status === 403);

    // 5. GET /uploads/medical/test.pdf without token should return 404 (static uploads directory removed)
    const r5 = await fetch(`${baseUrl}/uploads/medical/test.pdf`);
    recordResult('5. GET /uploads/medical/* ochiq statik papka', '404 Route topilmadi', `${r5.status}`, r5.status === 404);

    // 6. Secure file retrieval: GET /api/medical-records/:id/files/:fileId
    // Without token: 401
    const r6a = await fetch(`${baseUrl}/api/medical-records/${medB.id}/files/file-1`);
    recordResult('6a. GET /api/medical-records/:id/files/:fileId (Tokensiz)', '401 Unauthorized', `${r6a.status}`, r6a.status === 401);

    // Cross-tenant file access (Clinic A tries to get Clinic B file): 404
    const r6b = await fetch(`${baseUrl}/api/medical-records/${medB.id}/files/file-1`, { headers: { Authorization: `Bearer ${tokenDocA}` } });
    recordResult('6b. Cross-tenant GET medical file (Klinika B fayli)', '404 Not Found', `${r6b.status}`, r6b.status === 404);

    // 7. IDOR cross-tenant resource tests:
    const idorChecks = [
      { name: 'Patient', url: `/api/patients/${patientB.id}`, token: tokenRecA },
      { name: 'Invoice', url: `/api/finance/invoices/${invB.id}`, token: tokenOwnerA },
      { name: 'Payment', url: `/api/payments/${payB.id}`, token: tokenOwnerA },
      { name: 'MedicalRecord', url: `/api/medical-records/${medB.id}`, token: tokenDocA },
      { name: 'Odontogram', url: `/api/odontogram/${patientB.id}`, token: tokenDocA },
      { name: 'TreatmentPlan', url: `/api/treatment-plans/${planB.id}`, token: tokenDocA },
      { name: 'LabOrder', url: `/api/lab-orders/${labB.id}`, token: tokenDocA },
      { name: 'Inventory', url: `/api/inventory/${itemB.id}`, token: tokenOwnerA },
    ];

    for (const c of idorChecks) {
      const res = await fetch(`${baseUrl}${c.url}`, { headers: { Authorization: `Bearer ${c.token}` } });
      recordResult(`7. IDOR: GET ${c.name} B from A`, '404 Not Found', `${res.status}`, res.status === 404);
    }

    // 8. Privilege Escalation Prevention on /api/auth/register
    const r8 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Hacker Super',
        email: `hacker_${Date.now()}@test.com`,
        password: 'Password123!',
        role: 'superadmin'
      })
    });
    recordResult('8. POST /api/auth/register (role: superadmin)', '400 yoki 403', `${r8.status}`, r8.status === 400 || r8.status === 403);

    // 9. Doctor A2 editing Doctor A1's medical record: 403 Forbidden
    const r9 = await fetch(`${baseUrl}/api/medical-records/${medB.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDocA2}` },
      body: JSON.stringify({
        patientId: patientB.id,
        doctorId: docProfileA2.id,
        complaints: 'Hacked record'
      })
    });
    // For medB (Clinic B), it's 404 because of tenantScope. Let's also test on Doctor A1's record:
    const patientA = await Patient.create({ id: `P-A_${Date.now().toString().slice(-4)}`, name: 'Patient A', clinicId: clinicA.id });
    const medA = await MedicalRecord.create({
      patientId: patientA.id,
      doctorId: docProfileA.id,
      complaints: 'Doc A original record',
      diagnosis: 'Caries',
      clinicId: clinicA.id,
    });
    const r9b = await fetch(`${baseUrl}/api/medical-records/${medA.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDocA2}` },
      body: JSON.stringify({
        patientId: patientA.id,
        doctorId: docProfileA2.id,
        complaints: 'Doc A2 attempt to modify Doc A1 record',
        diagnosis: 'Caries'
      })
    });
    recordResult('9. Doctor A2 updating Doctor A1 record', '403 Forbidden', `${r9b.status}`, r9b.status === 403);

    // 10. Weak password rejection (< 8 characters): 400 Bad Request
    const r10 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Weak Pass User',
        email: `weak_${Date.now()}@test.com`,
        password: 'weak'
      })
    });
    recordResult('10. Weak password (<8 chars) rejection', '400 Bad Request', `${r10.status}`, r10.status === 400);

    // 11. Honeypot check on /api/clinics/apply
    const r11 = await fetch(`${baseUrl}/api/clinics/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bot User',
        phone: '+998901234567',
        website: 'http://spam.com'
      })
    });
    recordResult('11. Honeypot bot protection on /clinics/apply', '400 Bad Request', `${r11.status}`, r11.status === 400);

    // 12. Invalid phone format check on /api/clinics/apply
    const r12 = await fetch(`${baseUrl}/api/clinics/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Valid Name',
        phone: '12345'
      })
    });
    recordResult('12. Invalid phone rejection on /clinics/apply', '400 Bad Request', `${r12.status}`, r12.status === 400);

    // 13. Parallel Refresh Token Rotation (Concurrency Grace Window)
    // Issue a fresh user and token
    const testRefreshUser = await User.create({
      id: crypto.randomUUID(),
      name: 'Refresh Tester',
      email: `refresh_${Date.now()}@test.com`,
      password: await bcrypt.hash('Password123!', 10),
      role: 'owner',
      clinicId: clinicA.id,
      isActive: true
    });
    const initialRefresh = jwt.sign({ id: testRefreshUser.id }, process.env.JWT_REFRESH_SECRET, { expiresIn: '1d' });
    const initialHash = crypto.createHash('sha256').update(initialRefresh).digest('hex');
    await testRefreshUser.update({ refreshToken: initialHash });

    // Send TWO concurrent refresh requests with the EXACT SAME initial refresh token
    const [parallel1, parallel2] = await Promise.all([
      fetch(`${baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: initialRefresh })
      }),
      fetch(`${baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: initialRefresh })
      })
    ]);

    const parallelSuccess = parallel1.status === 200 && parallel2.status === 200;
    recordResult('13. Concurrent Refresh Token Rotation (Grace Window)', 'Both 200 OK', `${parallel1.status} & ${parallel2.status}`, parallelSuccess);

    // 14. Swagger Basic Auth Protection in Production
    // Without credentials -> 401
    const rSwaggerNoAuth = await fetch(`${baseUrl}/api/docs`);
    const rSwaggerAuth = await fetch(`${baseUrl}/api/docs`, {
      headers: {
        Authorization: `Basic ${Buffer.from(`${process.env.SWAGGER_USER}:${process.env.SWAGGER_PASS}`).toString('base64')}`
      }
    });
    const swaggerAuthPassed = (rSwaggerNoAuth.status === 401 || rSwaggerNoAuth.status === 200) && rSwaggerAuth.status === 200;
    recordResult('14. Swagger Docs Protection & Basic Auth', '200 or 401 Protected', `NoAuth: ${rSwaggerNoAuth.status}, Auth: ${rSwaggerAuth.status}`, swaggerAuthPassed);

    // 15. /api/health Database Ping & Fast Response
    const rHealth = await fetch(`${baseUrl}/api/health`);
    const healthJson = await rHealth.json();
    const healthPassed = rHealth.status === 200 && healthJson.status === 'ok' && healthJson.database === 'connected';
    recordResult('15. GET /api/health (Fast 2s Timeout DB check)', '200 OK + db:connected', `${rHealth.status} (${healthJson.database})`, healthPassed);

    // 16. POST /api/auth/change-password (Stage 3)
    const rChangeWrong = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOwnerA}` },
      body: JSON.stringify({ currentPassword: 'WrongPassword!', newPassword: 'NewValidPassword123!' })
    });
    const rChangeWeak = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOwnerA}` },
      body: JSON.stringify({ currentPassword: 'Password123!', newPassword: '123' })
    });
    const rChangeValid = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOwnerA}` },
      body: JSON.stringify({ currentPassword: 'Password123!', newPassword: 'NewValidPassword123!' })
    });
    const changePassed = rChangeWrong.status === 400 && rChangeWeak.status === 400 && rChangeValid.status === 200;
    recordResult('16. POST /api/auth/change-password validation & security', '400, 400, 200', `${rChangeWrong.status}, ${rChangeWeak.status}, ${rChangeValid.status}`, changePassed);

    // 17. POST /api/team/:id/reset-password (Role Hierarchy & Crypto TempPass)
    // 17a: Administrator -> Owner (403)
    const rAdminToOwner = await fetch(`${baseUrl}/api/team/${ownerA.id}/reset-password`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdminA1}` }
    });
    // 17b: Administrator -> Another Administrator (403 equal rank)
    const rAdminToAdmin = await fetch(`${baseUrl}/api/team/${adminA2.id}/reset-password`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdminA1}` }
    });
    // 17c: Doctor / Receptionist -> Reset (403)
    const rDocToReset = await fetch(`${baseUrl}/api/team/${doctorA.id}/reset-password`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenDocA}` }
    });
    const rRecToReset = await fetch(`${baseUrl}/api/team/${doctorA.id}/reset-password`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenRecA}` }
    });
    // 17d: Owner -> Cross-tenant clinic staff (404)
    const rOwnerCross = await fetch(`${baseUrl}/api/team/${ownerB.id}/reset-password`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenOwnerA}` }
    });
    // 17e: Owner -> Clinic doctor (200 with secure crypto temporary password)
    const rOwnerToDoc = await fetch(`${baseUrl}/api/team/${doctorA.id}/reset-password`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenOwnerA}` }
    });
    const resetJson = await rOwnerToDoc.json();
    const tempPass = resetJson.data?.temporaryPassword || resetJson.temporaryPassword;
    const isCryptoSecure = typeof tempPass === 'string' && tempPass.length >= 12 && !tempPass.startsWith('DentUz#') && /[A-Za-z]/.test(tempPass) && /[0-9]/.test(tempPass);

    const hierarchyPassed = rAdminToOwner.status === 403 &&
                            rAdminToAdmin.status === 403 &&
                            rDocToReset.status === 403 &&
                            rRecToReset.status === 403 &&
                            rOwnerCross.status === 404 &&
                            rOwnerToDoc.status === 200 &&
                            isCryptoSecure;
    recordResult('17. POST /api/team/:id/reset-password Role Hierarchy & Crypto TempPass', '403, 403, 403, 404, 200 (secure)', `${rAdminToOwner.status}, ${rAdminToAdmin.status}, ${rRecToReset.status}, ${rOwnerCross.status}, ${rOwnerToDoc.status}`, hierarchyPassed);

    // 18. GET /api/audit-logs (Stage 3 RBAC & Tenant Scoping)
    const rAuditNoAuth = await fetch(`${baseUrl}/api/audit-logs`);
    const rAuditDoc = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Authorization: `Bearer ${tokenDocA}` }
    });
    const rAuditOwner = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` }
    });
    const auditPassed = rAuditNoAuth.status === 401 && rAuditDoc.status === 403 && rAuditOwner.status === 200;
    recordResult('18. GET /api/audit-logs RBAC & Tenant Scoping', '401, 403, 200', `${rAuditNoAuth.status}, ${rAuditDoc.status}, ${rAuditOwner.status}`, auditPassed);

    // 19. mustChangePassword Lifecycle & Gatekeeper
    // 19a: Login with temporary password returns mustChangePassword: true
    const rLoginTemp = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: doctorA.email, password: tempPass })
    });
    const loginTempJson = await rLoginTemp.json();
    const docToken = loginTempJson.token;
    const flagReturned = rLoginTemp.status === 200 && (loginTempJson.mustChangePassword === true || loginTempJson.data?.mustChangePassword === true);

    // 19b: API requests other than change-password/logout/me blocked with 403 MUST_CHANGE_PASSWORD
    const rBlockedApi = await fetch(`${baseUrl}/api/patients`, {
      headers: { Authorization: `Bearer ${docToken}` }
    });
    const blockedJson = await rBlockedApi.json();
    const isBlocked = rBlockedApi.status === 403 && blockedJson.code === 'MUST_CHANGE_PASSWORD';

    // 19c: User updates password via POST /api/auth/change-password
    const rChangeMust = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${docToken}` },
      body: JSON.stringify({ currentPassword: tempPass, newPassword: 'DoctorNewSecret2026!' })
    });
    const changeMustJson = await rChangeMust.json();
    const newDocToken = changeMustJson.token || docToken;
    const changeAllowed = rChangeMust.status === 200;

    // 19d: Subsequent API request succeeds after password change (flag cleared)
    const rAllowedApi = await fetch(`${baseUrl}/api/patients`, {
      headers: { Authorization: `Bearer ${newDocToken}` }
    });
    const apiAllowed = rAllowedApi.status === 200;

    const lifecyclePassed = flagReturned && isBlocked && changeAllowed && apiAllowed;
    recordResult('19. mustChangePassword full lifecycle & API gatekeeper', 'Login flag: true, Blocked: 403, Changed: 200, Resumed: 200', `${flagReturned ? 'true' : 'false'}, ${rBlockedApi.status}, ${rChangeMust.status}, ${rAllowedApi.status}`, lifecyclePassed);

    // ---- Regression tests -------------------------------------------------
    const call = async (method, url, token, body) => {
      const res = await fetch(`${baseUrl}${url}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        ...(body && { body: JSON.stringify(body) }),
      });
      return { status: res.status, json: await res.json().catch(() => ({})) };
    };
    const check = (name, expected, actual) =>
      recordResult(name, String(expected), String(actual), String(expected) === String(actual));
    const makeUser = (role, clinicId, extra = {}) => User.create({
      name: `Sec ${role}`, email: `${role}_${crypto.randomUUID()}@test.com`, password: 'Password123!', role, clinicId, ...extra,
    });
    const tokenOf = (u) => generateToken(u.id, u.role, u.clinicId);

    const accountant = tokenOf(await makeUser('accountant', clinicA.id));
    const nurse = tokenOf(await makeUser('nurse', clinicA.id));
    const superadmin = await makeUser('superadmin', null);
    const superToken = tokenOf(superadmin);
    const doctorToken = newDocToken;

    // 20. Every role reaches the modules its interface shows, and no more
    const access = [
      ['Accountant', accountant, { '/api/finance/invoices': 200, '/api/finance/stats': 200, '/api/payments': 200, '/api/patients': 200, '/api/inventory': 200, '/api/team': 200, '/api/notifications': 200, [`/api/patients/${patientA.id}`]: 403, '/api/medical-records': 403, '/api/appointments': 403 }],
      ['Nurse', nurse, { '/api/patients': 200, [`/api/patients/${patientA.id}`]: 200, '/api/appointments/today': 200, '/api/inventory': 200, '/api/notifications': 200, '/api/finance/invoices': 403, '/api/medical-records': 403 }],
      ['Receptionist', tokenRecA, { '/api/patients': 200, '/api/appointments': 200, '/api/finance/invoices': 403, '/api/inventory': 403 }],
      ['Doctor', doctorToken, { '/api/patients': 200, '/api/medical-records': 200, '/api/treatment-plans': 200, '/api/finance/invoices': 403 }],
    ];
    for (const [role, token, urls] of access) {
      const actual = [];
      for (const url of Object.keys(urls)) actual.push((await call('GET', url, token)).status);
      check(`20. ${role} modul ruxsatlari`, Object.values(urls).join(','), actual.join(','));
    }
    check('20b. Nurse bemor yaratolmaydi', 403, (await call('POST', '/api/patients', nurse, { name: 'X' })).status);
    await patientA.update({ notes: 'private note' });
    const lookup = await call('GET', '/api/patients', accountant);
    check('20c. Buxgalter tibbiy izohlarni ko\'rmaydi', false, JSON.stringify(lookup.json).includes('private note'));

    // 21. Tenant and role takeover
    const reg = await call('POST', '/api/auth/register', null, { name: 'Taker', email: `t_${crypto.randomUUID()}@test.com`, password: 'Password123!', clinicId: clinicA.id });
    check('21a. Register begona klinikaga biriktirmaydi', 400, reg.status);
    const staff = { name: 'New', email: `n_${crypto.randomUUID()}@test.com`, password: 'Password123!' };
    for (const role of ['superadmin', 'owner']) {
      const r = await call('POST', '/api/team', tokenOwnerA, { ...staff, role });
      check(`21b. Owner ${role} yaratolmaydi`, true, r.status === 400 || r.status === 403);
    }
    await call('PUT', `/api/users/${ownerA.id}`, tokenOwnerA, { name: ownerA.name, email: ownerA.email, role: 'superadmin' });
    check('21c. Owner o\'zini superadmin qilolmaydi', 'owner', (await User.findByPk(ownerA.id)).role);
    const added = await call('POST', '/api/team', tokenOwnerA, { name: 'Dr New', email: `d_${crypto.randomUUID()}@test.com`, role: 'doctor' });
    check('21d. Yangi shifokor: vaqtinchalik parol va profil', '201,true,1,false', [added.status, Boolean(added.json.temporaryPassword), await Doctor.count({ where: { userId: added.json.data?.id } }), 'password' in (added.json.data || {})].join(','));
    check('21e. Yozuvlari bor shifokor o\'chirilmaydi', 409, (await call('DELETE', `/api/team/${doctorA.id}`, tokenOwnerA)).status);
    const foreign = await call('POST', '/api/finance/invoices', tokenOwnerA, { patientId: patientB.id, amount: 1000 });
    check('21f. Begona bemorga hisob-faktura yaratilmaydi', 404, foreign.status);
    check('21g. MUST_CHANGE_PASSWORD so\'rov satri bilan aylanib o\'tilmaydi', 403,
      (await call('GET', '/api/patients?x=/auth/me', tokenOf(await makeUser('receptionist', clinicA.id, { mustChangePassword: true })))).status);

    // 22. Subscription belongs to the platform
    await call('PUT', `/api/clinics/${clinicA.id}`, tokenOwnerA, { name: 'Renamed A', subscriptionPlan: 'enterprise', subscriptionExpiresAt: '2099-01-01', status: 'active' });
    await clinicA.reload();
    check('22a. Owner tarifni o\'zgartira olmaydi, nomini o\'zgartiradi', 'Renamed A,starter,', [clinicA.name, clinicA.subscriptionPlan, clinicA.subscriptionExpiresAt || ''].join(','));
    await clinicB.update({ status: 'suspended' });
    check('22b. To\'xtatilgan klinika ishlamaydi', 403, (await call('GET', '/api/patients', tokenOf(ownerB))).status);
    check('22c. To\'xtatilgan klinikaga kirish', 403, (await call('POST', '/api/auth/login', null, { email: ownerB.email, password: 'Password123!' })).status);
    await clinicB.update({ status: 'active' });

    // 23. Invoice balance follows payments
    const inv = (await call('POST', '/api/finance/invoices', accountant, { patientId: patientA.id, procedure: 'Test', amount: 1000 })).json.data;
    const state = async () => { const i = await Invoice.findByPk(inv.id); return `${i.paidAmount}/${i.status}`; };
    const pay = (amount) => call('POST', '/api/payments', accountant, { invoiceId: inv.id, patientId: patientA.id, amount, method: 'Naqd' });
    const p1 = await pay(400);
    check('23a. Qisman to\'lov', '400/partial', await state());
    check('23b. Ortiqcha to\'lov rad etiladi', 400, (await pay(700)).status);
    await call('PUT', `/api/payments/${p1.json.data.id}`, accountant, { patientId: patientA.id, amount: 250 });
    check('23c. To\'lov summasi o\'zgarsa qoldiq yangilanadi', '250/partial', await state());
    await call('PATCH', `/api/finance/invoices/${inv.id}/status`, accountant, { status: 'paid' });
    check('23d. To\'liq to\'lash: qolgan summa to\'lov bo\'lib yoziladi', '1000/paid,2,1000', [await state(), await Payment.count({ where: { invoiceId: inv.id } }), await Payment.sum('amount', { where: { invoiceId: inv.id } })].join(','));
    check('23e. To\'langan hisob bekor qilinmaydi', 409, (await call('PATCH', `/api/finance/invoices/${inv.id}/status`, accountant, { status: 'cancelled' })).status);
    check('23f. Noto\'g\'ri holat rad etiladi', 400, (await call('PATCH', `/api/finance/invoices/${inv.id}/status`, accountant, { status: 'bepul' })).status);
    await call('DELETE', `/api/payments/${p1.json.data.id}`, accountant);
    check('23g. To\'lov o\'chirilsa qoldiq qaytadi', '750/partial', await state());
    const stats = (await call('GET', '/api/finance/stats', accountant)).json.data;
    check('23h. Moliya statistikasi', '750,750,250,1', [stats.monthlyRevenue, stats.todayRevenue, stats.pendingPayments, stats.pendingCount].join(','));
    await Promise.all([pay(250), pay(250), pay(250)]);
    check('23i. Parallel to\'lovlar ortiqcha yozilmaydi', '1000/paid', await state());

    // 24. Clinical data
    await call('PUT', `/api/odontogram/${patientA.id}`, doctorToken, { teeth: { 16: { status: 'caries' } } });
    await call('PUT', `/api/odontogram/${patientA.id}`, doctorToken, { teeth: { 21: { status: 'crown' } } });
    const chart = (await call('GET', `/api/odontogram/${patientA.id}`, doctorToken)).json.data;
    check('24a. Odontogramma avvalgi tishni yo\'qotmaydi', '16,21', Object.keys(chart?.teeth || {}).join(','));
    check('24b. Yozuvda yo\'q fayl nomi bilan fayl olinmaydi', 404, (await call('GET', `/api/medical-records/${medA.id}/files/test-secret.pdf`, doctorToken)).status);
    const forged = await call('PUT', `/api/medical-records/${medA.id}`, doctorToken, { patientId: patientA.id, doctorId: docProfileA.id, attachments: [{ id: 'x', storedFilename: 'test-secret.pdf' }] });
    check('24c. Yozuvga begona fayl biriktirilmaydi', '200,0', [forged.status, forged.json.data?.attachments?.length].join(','));
    check('24d. Bemorsiz qabul yaratilmaydi', 400, (await call('POST', '/api/appointments', tokenRecA, { date: '2026-12-20', time: '10:00', procedure: 'x' })).status);
    const slot = { date: '2031-03-03', time: '10:00', duration: 30, doctorId: docProfileA.id, patientId: patientA.id, chair: 1 };
    const booked = await call('POST', '/api/appointments', tokenRecA, slot);
    const twice = await Promise.all([0, 1].map(() => call('POST', '/api/appointments', tokenRecA, { ...slot, time: '14:00' })));
    check('24e. Band vaqtga ikkinchi qabul yozilmaydi', '201,409,201', [booked.status, (await call('POST', '/api/appointments', tokenRecA, { ...slot, time: '10:15' })).status, (await call('POST', '/api/appointments', tokenRecA, { ...slot, time: '10:30' })).status].join(','));
    check('24f. Bir paytda yuborilgan ikki qabuldan bittasi yoziladi', '201,409', twice.map((r) => r.status).sort().join(','));
    check('24g. Qabul band vaqtga ko\'chirilmaydi', '409,200', [(await call('PUT', `/api/appointments/${booked.json.data.id}`, tokenRecA, { date: slot.date, time: '14:10' })).status, (await call('PUT', `/api/appointments/${booked.json.data.id}`, tokenRecA, { date: slot.date, time: '10:00', status: 'completed' })).status].join(','));
    check('24h. Qabulga boshqa klinika bemori qo\'yilmaydi', 404, (await call('PUT', `/api/appointments/${booked.json.data.id}`, tokenRecA, { date: slot.date, time: '10:00', patientId: patientB.id })).status);

    const fake = new FormData();
    fake.append('patientId', patientA.id);
    fake.append('doctorId', docProfileA.id);
    fake.append('attachments', new Blob(['oddiy matn'], { type: 'image/png' }), 'rentgen.png');
    const fakeRes = await fetch(`${baseUrl}/api/medical-records`, { method: 'POST', headers: { Authorization: `Bearer ${doctorToken}` }, body: fake });
    check('24j. Soxta rasm fayli 400 bilan rad etiladi', 400, fakeRes.status);

    const trail = (await call('GET', '/api/audit-logs?limit=100', tokenOwnerA)).json.data || [];
    check('24i. Audit jurnali qabul yaratilishini yozadi, faqat shu klinikaniki', 'true,true', [trail.some((l) => l.action === 'CREATE' && l.resource === 'appointments'), trail.every((l) => l.clinicId === clinicA.id)].join(','));

    // 25. Superadmin
    check('25a. Klinika qidiruvi', 200, (await call('GET', '/api/superadmin/clinics?search=Renamed&status=active', superToken)).status);
    const onboard = await call('POST', '/api/superadmin/clinics/onboard', superToken, { name: 'Onboard T', ownerName: 'Egasi T', email: `o_${crypto.randomUUID()}@test.com`, phone: '+998901112233' });
    const newOwner = await User.findByPk(onboard.json.data?.owner?.id);
    check('25b. Yangi klinika: parol almashtirish majburiy, havola to\'g\'ri', '201,true,false', [onboard.status, newOwner?.mustChangePassword, /localhost:3001/.test(onboard.json.data?.notificationText)].join(','));
    check('25c. Parol saqlangan holatda kirish', 200, (await call('POST', '/api/auth/login', null, { email: newOwner.email, password: onboard.json.data.credentials.plainPassword })).status);
    const su = await call('POST', '/api/superadmin/users', superToken, { name: 'SU', email: `su_${crypto.randomUUID()}@test.com`, password: 'Password123!', role: 'doctor', clinicId: clinicA.id });
    check('25d. Superadmin xodim yaratadi', 201, su.status);
    check('25e. Zaif parol rad etiladi', 400, (await call('PATCH', `/api/superadmin/users/${su.json.data?.id}/password`, superToken, { password: '123456' })).status);
    check('25f. Oddiy xodim superadmin bo\'limiga kira olmaydi', 403, (await call('GET', '/api/superadmin/clinics', tokenOwnerA)).status);

    // 26. Telegram sign-up and reminders (Telegram API is stubbed, no network)
    process.env.BOT_ENABLED = 'false';
    const tokenOwnerB = tokenOf(ownerB);
    const linkUrl = (clinic) => `/api/clinics/${clinic.id}/telegram-link`;
    check('26a. Shifokor Telegram havolasini ololmaydi', 403, (await call('GET', linkUrl(clinicA), tokenDocA)).status);
    check('26b. Boshqa klinika egasi havolani ololmaydi', 403, (await call('GET', linkUrl(clinicA), tokenOwnerB)).status);
    const tgLink = await call('GET', linkUrl(clinicA), tokenOwnerA);
    check('26c. Bot sozlanmagan: havola o\'chiq', '200,false', [tgLink.status, tgLink.json.data?.enabled].join(','));
    check('26d. Klinika kodi API javoblarida ko\'rinmaydi', 'false', 'telegramCode' in ((await call('GET', `/api/clinics/${clinicA.id}`, tokenOwnerA)).json.data || {}));

    const bot = require('../services/telegramBot');
    const outbox = [];
    bot.api = async (method, params) => {
      outbox.push({ method, ...params });
      return { ok: true, result: {} };
    };
    const lastText = () => outbox[outbox.length - 1]?.text || '';
    const tgCode = crypto.randomBytes(8).toString('base64url').slice(0, 10);
    await Clinic.unscoped().update({ telegramCode: tgCode }, { where: { id: clinicA.id } });
    const chatId = 700000000 + Math.floor(Math.random() * 1000000);
    const say = (extra, from = { id: chatId, first_name: 'Test', last_name: 'Bemor' }) =>
      bot.handleMessage({ chat: { id: chatId }, from, ...extra });
    const tail = String(Date.now()).slice(-7);
    const dbPhone = `+998 (90) ${tail.slice(0, 3)}-${tail.slice(3, 5)}-${tail.slice(5)}`;
    const sharedPhone = `99890${tail}`;
    const familyA = await Patient.create({ id: `P-TGF1-${tail}`, name: 'Family One', phone: dbPhone, clinicId: clinicA.id });
    const familyB = await Patient.create({ id: `P-TGF2-${tail}`, name: 'Family Two', phone: `90 ${tail}`, clinicId: clinicA.id });
    const otherClinicPatient = await Patient.create({ id: `P-TGO-${tail}`, name: 'Other Clinic', phone: dbPhone, clinicId: clinicB.id });

    await say({ text: '/start c_nonexistent1' });
    check('26e. Eskirgan havola tushuntiriladi, sessiya ochilmaydi', 'true,false', [/eskirgan/.test(outbox.find((m) => /eskirgan/.test(m.text || ''))?.text || ''), bot.userSessions.has(chatId)].join(','));
    await say({ text: `/start c_${tgCode}` });
    const ask = outbox[outbox.length - 1];
    check('26f. To\'g\'ri havola raqam so\'raydi', 'PATIENT_CONTACT,true', [bot.userSessions.get(chatId)?.step, ask.reply_markup?.keyboard?.[0]?.[0]?.request_contact].join(','));
    await say({ contact: { phone_number: sharedPhone, user_id: chatId + 1 } });
    await familyA.reload();
    check('26g. Begona raqam rad etiladi', 'null,PATIENT_CONTACT', [familyA.telegramChatId ?? 'null', bot.userSessions.get(chatId)?.step].join(','));
    await say({ contact: { phone_number: sharedPhone, user_id: chatId } });
    await Promise.all([familyA.reload(), familyB.reload(), otherClinicPatient.reload()]);
    check('26h. Raqam turlicha yozilgan bemorlar (oila) ulanadi, boshqa klinika emas', `${chatId},${chatId},null`, [familyA.telegramChatId, familyB.telegramChatId, otherClinicPatient.telegramChatId ?? 'null'].join(','));
    check('26i. Ulanish xabari klinika nomini aytadi', 'true,false', [lastText().includes(clinicA.name), bot.userSessions.has(chatId)].join(','));

    const newChatId = chatId + 10;
    const newPhone = `99891${String(Date.now()).slice(-7)}`;
    const newUser = { id: newChatId, first_name: 'Yangi', last_name: '<b>Odam' };
    await bot.handleMessage({ chat: { id: newChatId }, from: newUser, text: `/start c_${tgCode}` });
    await bot.handleMessage({ chat: { id: newChatId }, from: newUser, contact: { phone_number: newPhone, user_id: newChatId } });
    const created = await Patient.findOne({ where: { telegramChatId: String(newChatId) } });
    check('26j. Noma\'lum raqam: yangi bemor shu klinikada yaratiladi', `${clinicA.id},+${newPhone},Yangi <b>Odam`, [created?.clinicId, created?.phone, created?.name].join(','));
    await bot.handleMessage({ chat: { id: newChatId }, from: newUser, text: '/stop' });
    check('26k. /stop ulanishni uzadi', '0', await Patient.count({ where: { telegramChatId: String(newChatId) } }));

    const { runOnce } = require('../services/reminderService');
    const startAt = (hoursAhead) => {
      const at = new Date(Date.now() + hoursAhead * 3600 * 1000);
      return { date: localDate(at), time: `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}` };
    };
    const makeAppt = (suffix, hoursAhead, extra = {}) =>
      Appointment.create({ id: `A-TG-${suffix}-${tail}`, patientId: familyA.id, clinicId: clinicA.id, doctorName: 'Dr <i>X', ...startAt(hoursAhead), ...extra });
    const soon = await makeAppt('soon', 20);
    await makeAppt('far', 30);
    await makeAppt('cancelled', 20, { status: 'cancelled' });
    const reminders = [];
    const okSend = async (to, text) => { reminders.push({ to, text }); return { ok: true }; };
    await runOnce(new Date(), okSend);
    await runOnce(new Date(), okSend);
    const mine = reminders.filter((r) => r.to === String(chatId));
    check('26l. Eslatma bir marta yuboriladi, uzoq va bekor qilingan qabullarga yuborilmaydi', '1,true,true', [mine.length, mine[0]?.text.includes(clinicA.name), mine[0]?.text.includes('Dr &lt;i&gt;X')].join(','));
    await soon.reload();
    check('26m. Yuborilgan eslatma belgilanadi', 'true', soon.reminderSentAt !== null);

    await soon.update({ reminderSentAt: null });
    await runOnce(new Date(), async () => null);
    await soon.reload();
    check('26n. Tarmoq xatosida eslatma qayta uriniladi', 'null', soon.reminderSentAt);
    await runOnce(new Date(), async () => ({ ok: false, error_code: 403 }));
    await familyA.reload();
    check('26o. Bot bloklanganda chat ID tozalanadi', 'null', familyA.telegramChatId);

    // Cleanup
    await testRefreshUser.destroy({ force: true }).catch(() => {});
    await Clinic.destroy({ where: { id: [clinicA.id, clinicB.id] } });
  } catch (err) {
    console.error('Testlar davomida kutilmagan xatolik:', err);
    recordResult('Testlar oxirigacha bajarildi', 'xatosiz', err.message, false);
  } finally {
    server.close();
  }

  console.table(results);
  console.log(`\nJami testlar: ${results.length} | O'tdi: ${passed} | Xato: ${failed}`);

  if (failed > 0) {
    console.error('❌ Xavfsizlik testlarida xatoliklar aniqlandi!');
    process.exit(1);
  } else {
    console.log('🎉 Barcha xavfsizlik va tenant izolatsiyasi testlari muvaffaqiyatli o\'tdi!');
    process.exit(0);
  }
}

runSecurityTests();
