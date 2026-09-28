const express = require('express');
const router = express.Router();
const {
	getCategories,
	getCategoryById,
	createCategory,
	updateCategory,
	deleteCategory,
} = require('../../controllers/admin/ProductCategory_Controller');

router.get('/', getCategories);
router.get('/:id', getCategoryById);
router.post('/', createCategory);
router.put('/:id', updateCategory);
router.delete('/:id', deleteCategory);

module.exports = router;
