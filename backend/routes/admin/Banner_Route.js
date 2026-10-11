const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const router = express.Router();
const renameUploadedFile = require('../../middleware/renameUploadedFile');
const { getBanners, getBannerById, createBanner, updateBanner, deleteBanner } = require('../../controllers/admin/Banner_Controller');

const uploadDirectory = path.join(__dirname, '..', 'public', 'media', 'banners');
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
		callback(null, file.mimetype.startsWith('image/'));
	},
	limits: { fileSize: 5 * 1024 * 1024 },
});

// Lấy danh sách banner (GET /api/banner)
router.get('/', getBanners);
router.get('/:id', getBannerById);

// Thêm banner mới (POST /api/banner)
router.post('/', upload.single('image'), renameUploadedFile(['title']), createBanner);
router.put('/:id', upload.single('image'), renameUploadedFile(['title']), updateBanner);
router.delete('/:id', deleteBanner);

module.exports = router;
