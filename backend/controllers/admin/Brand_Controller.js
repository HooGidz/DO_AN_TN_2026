const fs = require('fs');
const path = require('path');
const pool = require('../../db');
const slugify = require('../../utils/slugify');

const uploadDirectory = path.join(__dirname, '..', '..', 'public', 'media', 'brands');

const removeUploadedFile = (file) => {
	if (!file) return;
	fs.unlink(file.path, (err) => {
		if (err && err.code !== 'ENOENT') console.error(`Không thể dọn logo thương hiệu: ${err.message}`);
	});
};

const removeBrandLogo = (logo) => {
	if (!logo) return;
	const logoPath = path.join(uploadDirectory, path.basename(logo));
	fs.unlink(logoPath, (err) => {
		if (err && err.code !== 'ENOENT') console.error(`Không thể xóa logo thương hiệu: ${err.message}`);
	});
};

const isEnabled = (value, defaultValue = true) => {
	if (value === undefined || value === null || value === '') return defaultValue;
	return value === true || ['1', 'true'].includes(String(value).toLowerCase());
};

const parseBrandData = (body) => ({
	name: typeof body.brandname === 'string' ? body.brandname.trim() : '',
	description: typeof body.description === 'string' && body.description.trim() ? body.description.trim() : null,
	isActive: isEnabled(body.isactive),
	removeLogo: ['1', 'true'].includes(String(body.remove_logo).toLowerCase()),
});

const getBrands = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT brand_id, brandname, alias, logo, description, isactive, createdat FROM tbl_brand ORDER BY brandname, brand_id'
		);
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh sách thương hiệu' });
	}
};

const getBrandById = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT brand_id, brandname, alias, logo, description, isactive, createdat FROM tbl_brand WHERE brand_id = $1',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy thương hiệu' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy thương hiệu' });
	}
};

const createBrand = async (req, res) => {
	const data = parseBrandData(req.body);
	if (!data.name) {
		removeUploadedFile(req.file);
		return res.status(400).json({ message: 'Tên thương hiệu không được để trống' });
	}

	try {
		const result = await pool.query(
			'INSERT INTO tbl_brand (brandname, alias, logo, description, isactive) VALUES ($1, $2, $3, $4, $5) RETURNING brand_id, brandname, alias, logo, description, isactive, createdat',
			[data.name, slugify(data.name), req.file ? `/media/brands/${req.file.filename}` : null, data.description, data.isActive]
		);
		res.status(201).json(result.rows[0]);
	} catch (err) {
		removeUploadedFile(req.file);
		console.error(err.message);
		if (err.code === '23505') return res.status(409).json({ message: 'Tên thương hiệu đã tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi thêm thương hiệu' });
	}
};

const updateBrand = async (req, res) => {
	const data = parseBrandData(req.body);
	if (!data.name) {
		removeUploadedFile(req.file);
		return res.status(400).json({ message: 'Tên thương hiệu không được để trống' });
	}

	try {
		const current = await pool.query('SELECT logo FROM tbl_brand WHERE brand_id = $1', [req.params.id]);
		if (current.rows.length === 0) {
			removeUploadedFile(req.file);
			return res.status(404).json({ message: 'Không tìm thấy thương hiệu' });
		}

		const previousLogo = current.rows[0].logo;
		const logo = req.file
			? `/media/brands/${req.file.filename}`
			: data.removeLogo ? null : previousLogo;
		const result = await pool.query(
			'UPDATE tbl_brand SET brandname = $1, alias = $2, logo = $3, description = $4, isactive = $5 WHERE brand_id = $6 RETURNING brand_id, brandname, alias, logo, description, isactive, createdat',
			[data.name, slugify(data.name), logo, data.description, data.isActive, req.params.id]
		);

		if ((req.file || data.removeLogo) && previousLogo !== logo) removeBrandLogo(previousLogo);
		res.json(result.rows[0]);
	} catch (err) {
		removeUploadedFile(req.file);
		console.error(err.message);
		if (err.code === '23505') return res.status(409).json({ message: 'Tên thương hiệu đã tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi cập nhật thương hiệu' });
	}
};

const deleteBrand = async (req, res) => {
	try {
		const products = await pool.query('SELECT 1 FROM tbl_product WHERE brand_id = $1 LIMIT 1', [req.params.id]);
		if (products.rows.length > 0) {
			return res.status(409).json({ message: 'Không thể xóa thương hiệu đang được sử dụng bởi sản phẩm' });
		}
		const result = await pool.query(
			'DELETE FROM tbl_brand WHERE brand_id = $1 RETURNING brand_id, logo',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy thương hiệu' });
		removeBrandLogo(result.rows[0].logo);
		res.json({ message: 'Xóa thương hiệu thành công' });
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') return res.status(409).json({ message: 'Không thể xóa thương hiệu đang được sử dụng bởi sản phẩm' });
		res.status(500).json({ message: 'Lỗi Server khi xóa thương hiệu' });
	}
};

module.exports = { getBrands, getBrandById, createBrand, updateBrand, deleteBrand };
