const express = require('express');
const { getOrders, getOrderById, updateOrderStatus } = require('../../controllers/admin/Order_Controller');

const router = express.Router();

router.get('/', getOrders);
router.get('/:id', getOrderById);
router.patch('/:id/status', updateOrderStatus);

module.exports = router;