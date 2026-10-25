const express = require('express');
const router = express.Router();
const { getServiceDetail } = require('../../controllers/users/ServiceDetail_Conntroller');

router.get('/:alias', getServiceDetail);

module.exports = router;
