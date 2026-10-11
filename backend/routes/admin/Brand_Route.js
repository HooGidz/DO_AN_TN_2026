const express = require('express');
const fs = require('fs');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const renameUploadedFile = require('../../middleware/renameUploadedFile');
const uploadDirectory = path.join(__dirname, '..', '..', 'public', 'media', 'brands');
fs.mkdirSync(uploadDirectory, { recursive: true });
const upload = multer({
	storage: multer.diskStorage({
		destination: uploadDirectory,
		filename: (req, file, callback) => {
			const extension = path.extname(file.originalname).toLowerCase();
			callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
		},
	}),
	fileFilter: (req, file, callback) => {
		if (!file.mimetype.startsWith('image/')) return callback(new Error('Chỉ được tải lên tệp hình ảnh'));
		callback(null, true);
	},
	limits: { fileSize: 5 * 1024 * 1024 },
});
const uploadBrandLogo = (req, res, next) => {
	upload.single('logo')(req, res, (err) => {
		if (!err) return next();
		const message = err.code === 'LIMIT_FILE_SIZE' ? 'Logo tải lên không được vượt quá 5 MB' : err.message;
		res.status(400).json({ message });
	});
};
const {
	getBrands,
	getBrandById,
	createBrand,
	updateBrand,
	deleteBrand,
} = require('../../controllers/admin/Brand_Controller');

router.get('/', getBrands);
router.get('/:id', getBrandById);
router.post('/', uploadBrandLogo, renameUploadedFile(['brandname'], 'brand'), createBrand);
router.put('/:id', uploadBrandLogo, renameUploadedFile(['brandname'], 'brand'), updateBrand);
router.delete('/:id', deleteBrand);

module.exports = router;
