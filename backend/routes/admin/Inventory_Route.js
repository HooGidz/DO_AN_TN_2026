const express = require('express');
const router = express.Router();
const {
	getInventoryOptions,
	getInventoryTransactions,
	getInventoryTransactionById,
	createInventoryTransaction,
	createOrderShipment,
	deleteInventoryTransaction,
} = require('../../controllers/admin/Inventory_Controller');

router.get('/options', getInventoryOptions);
router.post('/orders/:id/ship', createOrderShipment);
router.get('/', getInventoryTransactions);
router.get('/:id', getInventoryTransactionById);
router.post('/', createInventoryTransaction);
router.delete('/:id', deleteInventoryTransaction);

module.exports = router;
