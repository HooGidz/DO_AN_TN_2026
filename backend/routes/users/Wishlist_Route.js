const express = require('express');
const { getWishlist, addToWishlist, removeFromWishlist, toggleWishlist, checkWishlist, checkServiceWishlist } = require('../../controllers/users/Wishlist_Controller');
const requireUser = require('../../middleware/requireUser');

const router = express.Router();

router.get('/', requireUser, getWishlist);
router.get('/check/:productId', requireUser, checkWishlist);
router.get('/check-service/:serviceId', requireUser, checkServiceWishlist);
router.post('/toggle', requireUser, toggleWishlist);
router.post('/add', requireUser, addToWishlist);
router.delete('/:id', requireUser, removeFromWishlist);

module.exports = router;
