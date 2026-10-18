const pool = require("../../db");

const getLayoutMenus = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 
        menu_id AS "menu_id",
        name AS "name",
        alias AS "alias",
        description AS "description",
        position AS "position",
        parent_id AS "parent_id",
        isactive AS "isactive"
      FROM tbl_menu 
      WHERE isactive = TRUE 
      ORDER BY position ASC, menu_id ASC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error("Lỗi khi tải menu layout:", err.message);
    res.status(500).json({ message: "Lỗi Server khi tải menu layout" });
  }
};

const getLayoutCategories = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 
        category_id AS "category_id",
        category_id AS "Category_ID",
        categoryname AS "categoryname",
        categoryname AS "CategoryName",
        alias AS "alias",
        parent_id AS "parent_id",
        parent_id AS "Parent_ID",
        description AS "description",
        isactive AS "isactive"
      FROM tbl_productcategory 
      WHERE isactive = TRUE 
      ORDER BY category_id ASC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error("Lỗi khi tải danh mục layout:", err.message);
    res.status(500).json({ message: "Lỗi Server khi tải danh mục layout" });
  }
};

const getLayoutData = async (req, res) => {
  try {
    const [menus, categories] = await Promise.all([
      pool.query(
        `SELECT 
          menu_id AS "menu_id",
          name AS "name",
          alias AS "alias",
          description AS "description",
          position AS "position",
          parent_id AS "parent_id",
          isactive AS "isactive"
        FROM tbl_menu 
        WHERE isactive = TRUE 
        ORDER BY position ASC, menu_id ASC`
      ),
      pool.query(
        `SELECT 
          category_id AS "category_id",
          category_id AS "Category_ID",
          categoryname AS "categoryname",
          categoryname AS "CategoryName",
          alias AS "alias",
          parent_id AS "parent_id",
          parent_id AS "Parent_ID",
          description AS "description",
          isactive AS "isactive"
        FROM tbl_productcategory 
        WHERE isactive = TRUE 
        ORDER BY category_id ASC`
      ),
    ]);

    res.json({
      menus: menus.rows,
      categories: categories.rows,
    });
  } catch (err) {
    console.error("Lỗi khi tải dữ liệu layout:", err.message);
    res.status(500).json({ message: "Lỗi Server khi tải dữ liệu layout" });
  }
};

module.exports = {
  getLayoutMenus,
  getLayoutCategories,
  getLayoutData,
};


