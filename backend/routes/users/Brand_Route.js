const express = require('express');
const router = express.Router();
const { getGroupedBrands } = require('../../controllers/users/Brand_Controller');

router.get('/all-grouped', getGroupedBrands);
router.get('/', getGroupedBrands);

module.exports = router;
