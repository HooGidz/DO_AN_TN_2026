const express = require('express');
const router = express.Router();
const { getClinicCategories, getClinicCategoryById, createClinicCategory, updateClinicCategory, deleteClinicCategory } = require('../../controllers/admin/ClinicCategory_Controller');
router.get('/', getClinicCategories);
router.get('/:id', getClinicCategoryById);
router.post('/', createClinicCategory);
router.put('/:id', updateClinicCategory);
router.delete('/:id', deleteClinicCategory);
module.exports = router;

