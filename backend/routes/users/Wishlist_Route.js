const express = require('express');
const { getWishlist, addToWishlist, removeFromWishlist } = require('../../controllers/users/Wishlist_Controller');
const requireUser = require('../../middleware/requireUser');

const router = express.Router();

router.get('/', requireUser, getWishlist);
router.post('/add', requireUser, addToWishlist);
router.delete('/:id', requireUser, removeFromWishlist);

module.exports = router;
