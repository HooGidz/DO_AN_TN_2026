const express = require('express');
const {
  getProductQaOptions,
  getProductQas,
  getProductQaById,
  createProductQa,
  replyProductQa,
  updateProductQa,
  deleteProductQa,
} = require('../../controllers/admin/ProductQA_Controller');

const router = express.Router();

router.get('/options', getProductQaOptions);
router.get('/', getProductQas);
router.get('/:id', getProductQaById);
router.post('/', createProductQa);
router.post('/:id/reply', replyProductQa);
router.put('/:id', updateProductQa);
router.delete('/:id', deleteProductQa);

module.exports = router;
