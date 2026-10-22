const express = require('express');
const { getProductDetail } = require('../../controllers/users/ProductDetail_Controller');

const router = express.Router();

router.get('/:alias', getProductDetail);

module.exports = router;
