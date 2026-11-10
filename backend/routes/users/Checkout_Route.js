const express = require('express');
const router = express.Router();
const { 
  getUserAddresses, 
  addAccountAddress, 
  updateAccountAddress, 
  deleteAccountAddress, 
  setDefaultAddress 
} = require('../../controllers/users/UserAddress_Controller');
const { createOrder } = require('../../controllers/users/Checkout_Controller');
const requireUser = require('../../middleware/requireUser');

router.get('/', requireUser, getUserAddresses);
router.post('/', requireUser, addAccountAddress);
router.put('/:id', requireUser, updateAccountAddress);
router.delete('/:id', requireUser, deleteAccountAddress);
router.patch('/:id/set-default', requireUser, setDefaultAddress);
router.post('/orders', requireUser, createOrder);

module.exports = router;

