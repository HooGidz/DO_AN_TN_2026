const pool = require("../../db");
const slugify = require("../../utils/slugify");
const table = "tbl_cliniccategory";

const getClinicCategories = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM ${table} ORDER BY position, category_id`,
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: "Lỗi Server khi lấy danh mục phòng khám" });
  }
};
const getClinicCategoryById = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM ${table} WHERE category_id = $1`,
      [req.params.id],
    );
    if (!result.rows.length)
      return res
        .status(404)
        .json({ message: "Không tìm thấy danh mục phòng khám" });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: "Lỗi Server khi lấy danh mục phòng khám" });
  }
};
const parseData = (body) => {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const rawPosition =
    typeof body.position === "string" ? body.position.trim() : body.position;
  return {
    name,
    alias: slugify(name),
    description:
      typeof body.description === "string" && body.description.trim()
        ? body.description.trim()
        : null,
    position: Number(rawPosition),
    isActive:
      body.isactive === true ||
      body.isactive === 1 ||
      ["true", "1"].includes(String(body.isactive).toLowerCase()),
    validPosition:
      rawPosition !== "" &&
      rawPosition !== null &&
      rawPosition !== undefined &&
      Number.isInteger(Number(rawPosition)),
  };
};
const createClinicCategory = async (req, res) => {
  const data = parseData(req.body);
  if (!data.name)
    return res
      .status(400)
      .json({ message: "Tên danh mục không được để trống" });
  if (!data.validPosition)
    return res.status(400).json({ message: "Vị trí phải là số nguyên" });
  try {
    const result = await pool.query(
      `INSERT INTO ${table} (categoryname, alias, description, position, isactive) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [data.name, data.alias, data.description, data.position, data.isActive],
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    if (err.code === "23505")
      return res.status(409).json({ message: "Tên danh mục đã tồn tại" });
    res
      .status(500)
      .json({ message: "Lỗi Server khi thêm danh mục phòng khám" });
  }
};
const updateClinicCategory = async (req, res) => {
  const data = parseData(req.body);
  if (!data.name)
    return res
      .status(400)
      .json({ message: "Tên danh mục không được để trống" });
  if (!data.validPosition)
    return res.status(400).json({ message: "Vị trí phải là số nguyên" });
  try {
    const result = await pool.query(
      `UPDATE ${table} SET categoryname = $1, alias = $2, description = $3, position = $4, isactive = $5 WHERE category_id = $6 RETURNING *`,
      [
        data.name,
        data.alias,
        data.description,
        data.position,
        data.isActive,
        req.params.id,
      ],
    );
    if (!result.rows.length)
      return res
        .status(404)
        .json({ message: "Không tìm thấy danh mục phòng khám" });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    if (err.code === "23505")
      return res.status(409).json({ message: "Tên danh mục đã tồn tại" });
    res
      .status(500)
      .json({ message: "Lỗi Server khi cập nhật danh mục phòng khám" });
  }
};
const deleteClinicCategory = async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM ${table} WHERE category_id = $1 RETURNING category_id`,
      [req.params.id],
    );
    if (!result.rows.length)
      return res
        .status(404)
        .json({ message: "Không tìm thấy danh mục phòng khám" });
    res.json({
      message: "Xóa danh mục phòng khám thành công",
      category_id: result.rows[0].category_id,
    });
  } catch (err) {
    console.error(err.message);
    if (err.code === "23503")
      return res
        .status(409)
        .json({ message: "Không thể xóa danh mục đang được sử dụng" });
    res.status(500).json({ message: "Lỗi Server khi xóa danh mục phòng khám" });
  }
};
module.exports = {
  getClinicCategories,
  getClinicCategoryById,
  createClinicCategory,
  updateClinicCategory,
  deleteClinicCategory,
};
