const express = require('express');
const requireUser = require('../../middleware/requireUser');
const { uploadReviewImage } = require('../admin/ProductReview_Route');
const { createProductReview } = require('../../controllers/admin/ProductReview_Controller');

const router = express.Router();

router.post('/', requireUser, uploadReviewImage, createProductReview);

module.exports = router;
