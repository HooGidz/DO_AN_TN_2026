const express = require('express');
const { getCart, addToCart, updateQuantity, removeFromCart, clearCart, mergeCart } = require('../../controllers/users/Cart_Controller');
const router = express.Router();

router.get('/', getCart);
router.post('/add', addToCart);
router.post('/merge', mergeCart);
router.put('/update', updateQuantity);
router.delete('/remove/:productId', removeFromCart);
router.delete('/clear', clearCart);

module.exports = router;

