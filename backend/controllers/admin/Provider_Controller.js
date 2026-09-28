const pool = require('../../db');

const getProviders = async (req, res) => {
	try {
		const result = await pool.query('SELECT * FROM tbl_provider ORDER BY provider_id');
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh sách nhà cung cấp' });
	}
};

const getProviderById = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT * FROM tbl_provider WHERE provider_id = $1',
			[req.params.id]
		);
		if (result.rows.length === 0) {
			return res.status(404).json({ message: 'Không tìm thấy nhà cung cấp' });
		}
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy nhà cung cấp' });
	}
};

const parseProviderData = (body) => ({
	name: typeof body.name === 'string' ? body.name.trim() : '',
	address: typeof body.address === 'string' && body.address.trim() ? body.address.trim() : null,
	phone: typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null,
	email: typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null,
	description: typeof body.description === 'string' && body.description.trim() ? body.description.trim() : null,
	status: body.status === true || String(body.status) === '1',
});

const createProvider = async (req, res) => {
	try {
		const data = parseProviderData(req.body);
		if (!data.name) {
			return res.status(400).json({ message: 'Tên nhà cung cấp không được để trống' });
		}

		const result = await pool.query(
			'INSERT INTO tbl_provider (providername, address, phone, email, description, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
			[data.name, data.address, data.phone, data.email, data.description, data.status]
		);
		res.status(201).json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi thêm nhà cung cấp' });
	}
};

const updateProvider = async (req, res) => {
	try {
		const data = parseProviderData(req.body);
		if (!data.name) {
			return res.status(400).json({ message: 'Tên nhà cung cấp không được để trống' });
		}

		const result = await pool.query(
			'UPDATE tbl_provider SET providername = $1, address = $2, phone = $3, email = $4, description = $5, status = $6 WHERE provider_id = $7 RETURNING *',
			[data.name, data.address, data.phone, data.email, data.description, data.status, req.params.id]
		);
		if (result.rows.length === 0) {
			return res.status(404).json({ message: 'Không tìm thấy nhà cung cấp' });
		}
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi cập nhật nhà cung cấp' });
	}
};

const deleteProvider = async (req, res) => {
	try {
		const products = await pool.query(
			'SELECT 1 FROM tbl_product WHERE provider_id = $1 LIMIT 1',
			[req.params.id]
		);
		if (products.rows.length > 0) {
			return res.status(409).json({ message: 'Không thể xóa nhà cung cấp đang được sử dụng bởi sản phẩm' });
		}

		const result = await pool.query(
			'DELETE FROM tbl_provider WHERE provider_id = $1 RETURNING provider_id',
			[req.params.id]
		);
		if (result.rows.length === 0) {
			return res.status(404).json({ message: 'Không tìm thấy nhà cung cấp' });
		}
		res.json({ message: 'Xóa nhà cung cấp thành công' });
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') {
			return res.status(409).json({ message: 'Không thể xóa nhà cung cấp đang được sử dụng' });
		}
		res.status(500).json({ message: 'Lỗi Server khi xóa nhà cung cấp' });
	}
};

module.exports = { getProviders, getProviderById, createProvider, updateProvider, deleteProvider };
