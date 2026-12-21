const express = require("express");
const router = express.Router();
const patientController = require("../controller/patientsController");
const { validate } = require("../middleware/validate");
const { validatePatient, validateImport } = require("../validations/patientValidation");
const { authenticate, authorize } = require("../middleware/auth");

router.use(authenticate);

// Guards are set per route: this router is mounted at /api, so router.use(authorize)
// would also reject roles on every module mounted after it.
const canRead = authorize('owner', 'doctor', 'administrator', 'receptionist', 'nurse');
const canList = authorize('owner', 'doctor', 'administrator', 'receptionist', 'nurse', 'accountant');
const canWrite = authorize('owner', 'doctor', 'administrator', 'receptionist');

/**
 * @swagger
 * tags:
 *   name: Patients
 *   description: Patient management
 */

/**
 * @swagger
 * /api/patients:
 *   post:
 *     tags: [Patients]
 *     summary: Create a new patient
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *             properties:
 *               id:
 *                 type: string
 *                 example: P-1050
 *               name:
 *                 type: string
 *                 example: Alisher Usmonov
 *               phone:
 *                 type: string
 *                 example: +998 90 123 45 67
 *               birthdate:
 *                 type: string
 *                 format: date
 *                 example: 1990-05-15
 *               age:
 *                 type: integer
 *                 example: 36
 *               status:
 *                 type: string
 *                 enum: [today, scheduled, debtor, all]
 *                 example: scheduled
 *               allergies:
 *                 type: string
 *                 example: Penitsillin
 *               notes:
 *                 type: string
 *                 example: Birinchi tashrif
 *     responses:
 *       201:
 *         description: Patient created
 *       400:
 *         description: Invalid input
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Server error
 */
router.post("/patients", canWrite, validate(validatePatient), patientController.createPatient);

/**
 * @swagger
 * /api/patients/import:
 *   post:
 *     tags: [Patients]
 *     summary: Bulk import patients (for example from an Excel file) into the caller's clinic
 *     description: >
 *       Rows whose phone (last 9 digits) already exists in the clinic or earlier in the same request are skipped.
 *       Rows without a phone are skipped when a patient with the same name and birthdate exists.
 *       With dryRun the result is calculated but nothing is saved.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - rows
 *             properties:
 *               dryRun:
 *                 type: boolean
 *                 example: true
 *               rows:
 *                 type: array
 *                 maxItems: 2000
 *                 items:
 *                   type: object
 *                   required:
 *                     - name
 *                   properties:
 *                     name:
 *                       type: string
 *                       example: Alisher Usmonov
 *                     phone:
 *                       type: string
 *                       example: +998 90 123 45 67
 *                     birthdate:
 *                       type: string
 *                       format: date
 *                       example: 1990-05-15
 *                     allergies:
 *                       type: string
 *                     notes:
 *                       type: string
 *     responses:
 *       200:
 *         description: "{ created, skipped: [{ row, reason: phone|name }], errors: [{ row, message }] } where row is the 1-based position in rows"
 *       400:
 *         description: Invalid body or more than 2000 rows
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Role cannot create patients
 *       500:
 *         description: Server error
 */
router.post("/patients/import", canWrite, validate(validateImport), patientController.importPatients);

/**
 * @swagger
 * /api/patients:
 *   get:
 *     tags: [Patients]
 *     summary: Get all patients (supports search, filter, pagination)
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search query for patient name, phone, or ID
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [all, today, scheduled, debtor]
 *         description: Filter patients by status
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *         description: Number of items per page
 *     responses:
 *       200:
 *         description: Paginated list of patients with summary counts
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Server error
 */
router.get("/patients", canList, patientController.getPatients);

/**
 * @swagger
 * /api/patients/search:
 *   get:
 *     tags: [Patients]
 *     summary: Search patients by name, phone, or ID
 *     parameters:
 *       - in: query
 *         name: query
 *         schema:
 *           type: string
 *         required: true
 *         description: Search query for patient name, phone, or ID
 *     responses:
 *       200:
 *         description: List of patients matching search
 *       400:
 *         description: Search query is required
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Server error
 */
router.get("/patients/search", canList, patientController.searchPatient);

/**
 * @swagger
 * /api/patients/{id}:
 *   get:
 *     tags: [Patients]
 *     summary: Get patient by ID
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: Patient ID (e.g. P-1001)
 *     responses:
 *       200:
 *         description: Patient details
 *       400:
 *         description: Invalid patient ID
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Patient not found
 *       500:
 *         description: Server error
 */
router.get("/patients/:id", canRead, patientController.getPatientById);

/**
 * @swagger
 * /api/patients/{id}:
 *   put:
 *     tags: [Patients]
 *     summary: Update patient by ID
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: Patient ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               phone:
 *                 type: string
 *               status:
 *                 type: string
 *               allergies:
 *                 type: string
 *               notes:
 *                 type: string
 *               balance:
 *                 type: number
 *     responses:
 *       200:
 *         description: Patient updated
 *       400:
 *         description: Invalid input
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Patient not found
 *       500:
 *         description: Server error
 */
router.put("/patients/:id", canWrite, validate(validatePatient), patientController.updatePatient);

/**
 * @swagger
 * /api/patients/{id}:
 *   delete:
 *     tags: [Patients]
 *     summary: Delete patient by ID
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: string
 *         required: true
 *         description: Patient ID
 *     responses:
 *       200:
 *         description: Patient deleted
 *       400:
 *         description: Invalid patient ID
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Patient not found
 *       500:
 *         description: Server error
 */
router.delete("/patients/:id", canWrite, patientController.deletePatient);

module.exports = router;
