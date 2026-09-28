const express = require('express');
const { getDashboard } = require('../../controllers/admin/Dashboard_Controller');

const router = express.Router();
router.get('/', getDashboard);

module.exports = router;
