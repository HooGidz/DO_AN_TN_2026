const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const router = express.Router();
const renameUploadedFile = require('../../middleware/renameUploadedFile');
const {
  getClinicServices,
  getClinicServiceById,
  createClinicService,
  updateClinicService,
  deleteClinicService,
} = require('../../controllers/admin/Clinic_Controller');

const uploadDirectory = path.join(__dirname, '..', '..', 'public', 'media');
const clinicDirectory = path.join(uploadDirectory, 'clinic');
fs.mkdirSync(clinicDirectory, { recursive: true });
const upload = multer({
	storage: multer.diskStorage({
		destination: (req, file, callback) => callback(null, clinicDirectory),
		filename: (req, file, callback) => {
			const extension = path.extname(file.originalname).toLowerCase();
			callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
		},
	}),
	fileFilter: (req, file, callback) => callback(null, file.mimetype.startsWith('image/')),
	limits: { fileSize: 5 * 1024 * 1024 },
});

const uploadClinicFiles = (req, res, next) => {
	upload.fields([
		{ name: 'image', maxCount: 1 },
		{ name: 'sub_images', maxCount: 20 },
	])(req, res, (err) => {
		if (err) {
			Object.values(req.files || {}).flat().forEach((file) => {
				fs.unlink(file.path, () => {});
			});
			return res.status(400).json({ message: err.message });
		}
		next();
	});
};

router.get('/', getClinicServices);
router.get('/:id', getClinicServiceById);
router.post('/', uploadClinicFiles, renameUploadedFile(['title', 'servicename', 'name']), createClinicService);
router.put('/:id', uploadClinicFiles, renameUploadedFile(['title', 'servicename', 'name']), updateClinicService);
router.delete('/:id', deleteClinicService);

module.exports = router;


