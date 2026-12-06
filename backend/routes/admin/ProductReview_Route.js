const express = require('express');
const fs = require('fs');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const renameUploadedFile = require('../../middleware/renameUploadedFile');
const {
	getProductReviewOptions,
	getProductReviews,
	getProductReviewById,
	createProductReview,
	updateProductReview,
	deleteProductReview,
	setProductReviewVisibility,
} = require('../../controllers/admin/ProductReview_Controller');

const uploadDirectory = path.join(__dirname, '..', '..', 'public', 'media', 'product-reviews');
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

const uploadReviewImage = (req, res, next) => {
	upload.single('image')(req, res, (err) => {
		if (!err) return next();
		const message = err.code === 'LIMIT_FILE_SIZE' ? 'Ảnh tải lên không được vượt quá 5 MB' : err.message;
		res.status(400).json({ message });
	});
};

router.get('/options', getProductReviewOptions);
router.get('/', getProductReviews);
router.get('/:id', getProductReviewById);
router.post('/', uploadReviewImage, renameUploadedFile(['reviewername'], 'review'), createProductReview);
router.put('/:id', uploadReviewImage, renameUploadedFile(['reviewername'], 'review'), updateProductReview);
router.patch('/:id/visibility', setProductReviewVisibility);
router.delete('/:id', deleteProductReview);

module.exports = router;
module.exports.uploadReviewImage = uploadReviewImage;
