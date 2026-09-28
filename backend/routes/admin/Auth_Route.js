const express = require('express');
const router = express.Router();
const { login, getCurrentAdmin } = require('../../controllers/admin/Auth_Controller');
const requireAdmin = require('../../middleware/requireAdmin');

router.post('/login', login);
router.get('/me', requireAdmin, getCurrentAdmin);

module.exports = router;
