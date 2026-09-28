const express = require('express');
const router = express.Router();
const {
	getInventoryOptions,
	getInventoryTransactions,
	getInventoryTransactionById,
	createInventoryTransaction,
	updateInventoryTransaction,
	deleteInventoryTransaction,
} = require('../../controllers/admin/Inventory_Controller');

router.get('/options', getInventoryOptions);
router.get('/', getInventoryTransactions);
router.get('/:id', getInventoryTransactionById);
router.post('/', createInventoryTransaction);
router.put('/:id', updateInventoryTransaction);
router.delete('/:id', deleteInventoryTransaction);

module.exports = router;
