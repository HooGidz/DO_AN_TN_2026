const express = require('express');
const router = express.Router();
const { getMenus, getMenuById, createMenu, updateMenu, deleteMenu } = require('../../controllers/admin/Menu_Controller');

// Lấy danh sách menu (GET /api/menu)
router.get('/', getMenus);
router.get('/:id', getMenuById);

// Thêm menu mới (POST /api/menu)
router.post('/', createMenu);
router.put('/:id', updateMenu);
router.delete('/:id', deleteMenu);

module.exports = router;
