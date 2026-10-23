const express = require('express');
const requireUser = require('../../middleware/requireUser');
const { createProductQa } = require('../../controllers/admin/ProductQA_Controller');

const router = express.Router();

router.post('/', requireUser, createProductQa);

module.exports = router;