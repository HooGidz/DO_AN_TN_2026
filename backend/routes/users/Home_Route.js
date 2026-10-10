const express = require('express');
const { getHomeCategories, getHomeData } = require('../../controllers/users/Home_Controller');

const router = express.Router();

router.get('/categories', getHomeCategories);
router.get('/', getHomeData);

module.exports = router;