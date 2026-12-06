const express = require('express');
const { createContact } = require('../../controllers/admin/Contact_Controller');

const router = express.Router();

router.post('/', createContact);

module.exports = router;
