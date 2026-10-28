const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const router = express.Router();
const renameUploadedFile = require('../../middleware/renameUploadedFile');
const {
	getProducts,
	getProductById,
	createProduct,
	updateProduct,
	deleteProduct,
} = require('../../controllers/admin/Product_Controller');

const uploadDirectory = path.join(__dirname, '..', '..', 'public', 'media');
const productDirectory = path.join(uploadDirectory, 'products');
const detailImageDirectory = path.join(uploadDirectory, 'product-details');
fs.mkdirSync(productDirectory, { recursive: true });
fs.mkdirSync(detailImageDirectory, { recursive: true });
const upload = multer({
	storage: multer.diskStorage({
		destination: (req, file, callback) => callback(null, file.fieldname === 'detail_images' ? detailImageDirectory : productDirectory),
		filename: (req, file, callback) => {
			const extension = path.extname(file.originalname).toLowerCase();
			callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
		},
	}),
	fileFilter: (req, file, callback) => callback(null, file.mimetype.startsWith('image/')),
	limits: { fileSize: 5 * 1024 * 1024, files: 21 },
});

const uploadProductFiles = (req, res, next) => {
	upload.fields([
		{ name: 'image', maxCount: 1 },
		{ name: 'detail_images', maxCount: 20 },
		{ name: 'sub_images', maxCount: 20 },
	])(req, res, (err) => {
		if (err) {
			Object.values(req.files || {}).flat().forEach((file) => {
				fs.unlink(file.path, (unlinkError) => {
					if (unlinkError && unlinkError.code !== 'ENOENT') console.error(unlinkError.message);
				});
			});
			let message = err.message;
			if (err instanceof multer.MulterError) {
				message = err.code === 'LIMIT_FILE_SIZE'
					? 'Mỗi ảnh không được vượt quá 5 MB'
					: ['LIMIT_FILE_COUNT', 'LIMIT_UNEXPECTED_FILE'].includes(err.code)
						? 'Không thể tải lên quá 20 ảnh trong nội dung'
						: 'Dữ liệu ảnh hoặc nội dung gửi lên vượt quá giới hạn';
			}
			return res.status(err instanceof multer.MulterError ? 400 : 500).json({ message });
		}
		req.file = req.files?.image?.[0];
		next();
	});
};

router.get('/', getProducts);
router.get('/:id', getProductById);
router.post('/', uploadProductFiles, renameUploadedFile(['name']), createProduct);
router.put('/:id', uploadProductFiles, renameUploadedFile(['name']), updateProduct);
router.delete('/:id', deleteProduct);

module.exports = router;
