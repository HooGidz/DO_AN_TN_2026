const express = require('express');
const router = express.Router();
const {
	getContacts,
	getContactById,
	updateContact,
	deleteContact,
} = require('../../controllers/admin/Contact_Controller');

router.get('/', getContacts);
router.get('/:id', getContactById);
router.put('/:id', updateContact);
router.delete('/:id', deleteContact);

module.exports = router;