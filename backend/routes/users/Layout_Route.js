const express = require("express");
const {
  getLayoutMenus,
  getLayoutCategories,
  getLayoutData,
} = require("../../controllers/users/Layout_Controller");

const router = express.Router();

router.get("/menus", getLayoutMenus);
router.get("/categories", getLayoutCategories);
router.get("/", getLayoutData);

module.exports = router;


