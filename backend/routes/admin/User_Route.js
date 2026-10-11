const express = require('express');
const fs = require('fs');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const renameUploadedFile = require('../../middleware/renameUploadedFile');
const uploadDirectory = path.join(__dirname, '..', 'public', 'media', 'account');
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
const {
	getUsers,
	getUserById,
	getRoles,
	createUser,
	updateUser,
	deleteUser,
} = require('../../controllers/admin/User_Controller');

router.get('/', getUsers);
router.get('/roles', getRoles);
router.get('/:id', getUserById);
router.post('/', upload.single('image'), renameUploadedFile(['fullname', 'username']), createUser);
router.put('/:id', upload.single('image'), renameUploadedFile(['fullname', 'username']), updateUser);
router.delete('/:id', deleteUser);

module.exports = router;
