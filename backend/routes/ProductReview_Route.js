const express = require('express');
const router = express.Router();
const {
	getProductReviews,
	getProductReviewById,
	createProductReview,
	updateProductReview,
	deleteProductReview,
} = require('../controllers/ProductReview_Controller');

router.get('/', getProductReviews);
router.get('/:id', getProductReviewById);
router.post('/', createProductReview);
router.put('/:id', updateProductReview);
router.delete('/:id', deleteProductReview);

module.exports = router;
