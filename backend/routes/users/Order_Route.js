const express = require('express');
const router = express.Router();
const { getUserOrders, getOrderById, updateOrderInvoice, cancelOrder } = require('../../controllers/users/Order_Controller');
const requireUser = require('../../middleware/requireUser');

router.get('/', requireUser, getUserOrders);
router.get('/user', requireUser, getUserOrders);
router.get('/:id', requireUser, getOrderById);
router.put('/:id/invoice', requireUser, updateOrderInvoice);
router.patch('/:id/cancel', requireUser, cancelOrder);

module.exports = router;
