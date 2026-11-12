const express = require('express');
const router = express.Router();
const { getGlobalSearch } = require('../../controllers/users/Search_Controller');

router.get('/global', getGlobalSearch);

module.exports = router;
