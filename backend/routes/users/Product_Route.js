const express = require('express');
const {
  getProducts,
  getProductById,
  getProductFilters,
  getBrands,
  getSkinTypes,
  getSizes,
  getOrigins,
  getBestSellerProducts,
  getSearchSuggestions,
} = require('../../controllers/users/Product_Controller');

const router = express.Router();

router.get('/search-suggestions', getSearchSuggestions);
router.get('/filters', getProductFilters);
router.get('/brands', getBrands);
router.get('/skintypes', getSkinTypes);
router.get('/sizes', getSizes);
router.get('/origins', getOrigins);
router.get('/bestsellers', getBestSellerProducts);
router.get('/', getProducts);
module.exports = router;