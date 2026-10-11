const pool = require('../../db');
const slugify = require('../../utils/slugify');

const getCategories = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT * FROM tbl_productcategory ORDER BY category_id'
		);
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh mục sản phẩm' });
	}
};

const getCategoryById = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT * FROM tbl_productcategory WHERE category_id = $1',
			[req.params.id]
		);
		if (result.rows.length === 0) {
			return res.status(404).json({ message: 'Không tìm thấy danh mục sản phẩm' });
		}
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh mục sản phẩm' });
	}
};

const parseCategoryData = (body) => ({
	name: typeof body.name === 'string' ? body.name.trim() : '',
	description: typeof body.description === 'string' && body.description.trim()
		? body.description.trim()
		: null,
	parentId: body.parent_id === '' || body.parent_id === null || body.parent_id === undefined
		? null
		: Number(body.parent_id),
	isActive: body.isactive === true || String(body.isactive) === '1',
});

const validateCategoryData = (data) => {
	if (!data.name) return 'Tên danh mục không được để trống';
	if (data.parentId !== null && (!Number.isInteger(data.parentId) || data.parentId < 1)) {
		return 'Danh mục cha không hợp lệ';
	}
	return null;
};

const createCategory = async (req, res) => {
	try {
		const data = parseCategoryData(req.body);
		const validationError = validateCategoryData(data);
		if (validationError) return res.status(400).json({ message: validationError });

		const result = await pool.query(
			'INSERT INTO tbl_productcategory (categoryname, alias, parent_id, description, isactive) VALUES ($1, $2, $3, $4, $5) RETURNING *',
			[data.name, slugify(data.name), data.parentId, data.description, data.isActive]
		);
		res.status(201).json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') {
			return res.status(400).json({ message: 'Danh mục cha không tồn tại' });
		}
		res.status(500).json({ message: 'Lỗi Server khi thêm danh mục sản phẩm' });
	}
};

const updateCategory = async (req, res) => {
	try {
		const data = parseCategoryData(req.body);
		const validationError = validateCategoryData(data);
		if (validationError) return res.status(400).json({ message: validationError });
		if (data.parentId !== null) {
			if (String(data.parentId) === String(req.params.id)) {
				return res.status(400).json({ message: 'Danh mục không thể là danh mục cha của chính nó' });
			}
			const descendants = await pool.query(
				'WITH RECURSIVE descendants(category_id) AS (SELECT category_id FROM tbl_productcategory WHERE parent_id = $1 UNION ALL SELECT category.category_id FROM tbl_productcategory category JOIN descendants ON category.parent_id = descendants.category_id) SELECT category_id FROM descendants WHERE category_id = $2',
				[req.params.id, data.parentId]
			);
			if (descendants.rows.length > 0) {
				return res.status(400).json({ message: 'Không thể chọn danh mục con làm danh mục cha' });
			}
		}

		const result = await pool.query(
			'UPDATE tbl_productcategory SET categoryname = $1, alias = $2, parent_id = $3, description = $4, isactive = $5 WHERE category_id = $6 RETURNING *',
			[data.name, slugify(data.name), data.parentId, data.description, data.isActive, req.params.id]
		);
		if (result.rows.length === 0) {
			return res.status(404).json({ message: 'Không tìm thấy danh mục sản phẩm' });
		}
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') {
			return res.status(400).json({ message: 'Danh mục cha không tồn tại' });
		}
		res.status(500).json({ message: 'Lỗi Server khi cập nhật danh mục sản phẩm' });
	}
};

const deleteCategory = async (req, res) => {
	try {
		const products = await pool.query(
			'SELECT 1 FROM tbl_product_category_mapping WHERE category_id = $1 LIMIT 1',
			[req.params.id]
		);
		if (products.rows.length > 0) {
			return res.status(409).json({ message: 'Không thể xóa danh mục đang được sử dụng bởi sản phẩm' });
		}
		const result = await pool.query(
			'DELETE FROM tbl_productcategory WHERE category_id = $1 RETURNING category_id',
			[req.params.id]
		);
		if (result.rows.length === 0) {
			return res.status(404).json({ message: 'Không tìm thấy danh mục sản phẩm' });
		}
		res.json({ message: 'Xóa danh mục sản phẩm thành công' });
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') {
			return res.status(409).json({ message: 'Không thể xóa danh mục đang được sử dụng' });
		}
		res.status(500).json({ message: 'Lỗi Server khi xóa danh mục sản phẩm' });
	}
};

module.exports = {
	getCategories,
	getCategoryById,
	createCategory,
	updateCategory,
	deleteCategory,
};
