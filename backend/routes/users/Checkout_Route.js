const express = require('express');
const router = express.Router();
const { getUserAddresses, addAccountAddress, createOrder } = require('../../controllers/users/Checkout_Controller');
const requireUser = require('../../middleware/requireUser');

router.get('/', requireUser, getUserAddresses);
router.post('/', requireUser, addAccountAddress);
router.post('/orders', requireUser, createOrder);

module.exports = router;
