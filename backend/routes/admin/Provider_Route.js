const express = require('express');
const router = express.Router();
const {
	getProviders,
	getProviderById,
	createProvider,
	updateProvider,
	deleteProvider,
} = require('../../controllers/admin/Provider_Controller');

router.get('/', getProviders);
router.get('/:id', getProviderById);
router.post('/', createProvider);
router.put('/:id', updateProvider);
router.delete('/:id', deleteProvider);

module.exports = router;
