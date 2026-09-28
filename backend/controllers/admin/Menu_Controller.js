const pool = require('../../db');
const slugify = require('../../utils/slugify');

// Lấy danh sách Menu
const getMenus = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM tbl_menu');
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Lỗi Server khi lấy menu');
  }
};

const getMenuById = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM tbl_menu WHERE menu_id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy menu' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi lấy menu' });
  }
};

// Thêm Menu Mới
const createMenu = async (req, res) => {
  try {
    const { name, description, position, parent_id, isactive } = req.body;
    const menuName = typeof name === 'string' ? name.trim() : '';
    const menuAlias = slugify(menuName);
    const rawPosition = typeof position === 'string' ? position.trim() : position;
    const menuPosition = Number(rawPosition);
    if (!menuName) {
      return res.status(400).json({ message: 'Tên menu không được để trống' });
    }

    if (rawPosition === '' || rawPosition === null || rawPosition === undefined || !Number.isInteger(menuPosition)) {
      return res.status(400).json({ message: 'Vị trí menu phải là số nguyên' });
    }

    const newMenu = await pool.query(
      'INSERT INTO tbl_menu (name, alias, description, position, parent_id, isactive) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [menuName, menuAlias, description?.trim() || null, menuPosition, parent_id || null, Boolean(isactive)]
    );
    res.json(newMenu.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi thêm menu' });
  }
};

const updateMenu = async (req, res) => {
  try {
    const { name, description, position, parent_id, isactive } = req.body;
    const menuName = typeof name === 'string' ? name.trim() : '';
    const menuAlias = slugify(menuName);
    const rawPosition = typeof position === 'string' ? position.trim() : position;
    const menuPosition = Number(rawPosition);

    if (!menuName) return res.status(400).json({ message: 'Tên menu không được để trống' });
    if (rawPosition === '' || rawPosition === null || rawPosition === undefined || !Number.isInteger(menuPosition)) {
      return res.status(400).json({ message: 'Vị trí menu phải là số nguyên' });
    }
    if (parent_id !== null && parent_id !== undefined && String(parent_id) === String(req.params.id)) {
      return res.status(400).json({ message: 'Menu không thể là menu cha của chính nó' });
    }

    const result = await pool.query(
      'UPDATE tbl_menu SET name = $1, alias = $2, description = $3, position = $4, parent_id = $5, isactive = $6 WHERE menu_id = $7 RETURNING *',
      [menuName, menuAlias, typeof description === 'string' && description.trim() ? description.trim() : null, menuPosition, parent_id || null, Boolean(isactive), req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy menu' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi cập nhật menu' });
  }
};

const deleteMenu = async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM tbl_menu WHERE menu_id = $1 RETURNING menu_id',
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy menu' });
    res.json({ message: 'Xóa menu thành công', menu_id: result.rows[0].menu_id });
  } catch (err) {
    console.error(err.message);
    if (err.code === '23503') return res.status(409).json({ message: 'Không thể xóa menu đang có menu con' });
    res.status(500).json({ message: 'Lỗi Server khi xóa menu' });
  }
};

module.exports = {
  getMenus,
  getMenuById,
  createMenu,
  updateMenu,
  deleteMenu,
};