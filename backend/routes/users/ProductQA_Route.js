const express = require('express');
const requireUser = require('../../middleware/requireUser');
const { createProductQa, getMyProductQas } = require('../../controllers/admin/ProductQA_Controller');

const router = express.Router();

router.get('/', requireUser, getMyProductQas);
router.post('/', requireUser, createProductQa);

module.exports = router;