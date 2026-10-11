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
fs.mkdirSync(uploadDirectory, { recursive: true });
const upload = multer({
	storage: multer.diskStorage({
		destination: uploadDirectory,
		filename: (req, file, callback) => {
			const extension = path.extname(file.originalname).toLowerCase();
			callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
		},
	}),
	fileFilter: (req, file, callback) => callback(null, file.mimetype.startsWith('image/')),
	limits: { fileSize: 5 * 1024 * 1024 },
});

router.get('/', getProducts);
router.get('/:id', getProductById);
router.post('/', upload.single('image'), renameUploadedFile(['name']), createProduct);
router.put('/:id', upload.single('image'), renameUploadedFile(['name']), updateProduct);
router.delete('/:id', deleteProduct);

module.exports = router;
