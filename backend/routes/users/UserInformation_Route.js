const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const renameUploadedFile = require('../../middleware/renameUploadedFile');
const router = express.Router();
const { getInformation, updateInformation, changePassword } = require('../../controllers/users/UserInformation_Controller');
const requireUser = require('../../middleware/requireUser');

const avatarDirectory = path.join(__dirname, '..', '..', 'public', 'media', 'account');
fs.mkdirSync(avatarDirectory, { recursive: true });
const uploadAvatar = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, avatarDirectory),
    filename: (_req, file, callback) => callback(null, `${Date.now()}-${file.originalname}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype.startsWith('image/')) return callback(null, true);
    return callback(new Error('Chỉ được tải lên tệp hình ảnh'));
  },
});

router.get('/information', requireUser, getInformation);
router.get('/infomation', requireUser, getInformation);
router.put('/information', requireUser, uploadAvatar.single('avatar'), renameUploadedFile(['fullname'], 'avatar'), updateInformation);
router.put('/infomation', requireUser, uploadAvatar.single('avatar'), renameUploadedFile(['fullname'], 'avatar'), updateInformation);
router.put('/change-password', requireUser, changePassword);

module.exports = router;
