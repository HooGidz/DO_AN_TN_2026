const express = require('express');
const router = express.Router();
const {
  getServices,
  getServiceCategories,
  getSuggestedServices,
} = require('../../controllers/users/Service_Controller');

router.get('/categories', getServiceCategories);
router.get('/suggested', getSuggestedServices);
router.get('/', getServices);

module.exports = router;

