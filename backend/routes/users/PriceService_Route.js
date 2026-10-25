const express = require('express');
const router = express.Router();
const { getPriceServiceData } = require('../../controllers/users/PriceService_Controller');

router.get('/', getPriceServiceData);

module.exports = router;

