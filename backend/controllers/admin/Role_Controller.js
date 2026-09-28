const pool = require('../../db');

const getRoles = async (req, res) => {
	try {
		const result = await pool.query('SELECT role_id, rolename, description, isactive FROM tbl_role ORDER BY role_id');
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh sách vai trò' });
	}
};

const getRoleById = async (req, res) => {
	try {
		const result = await pool.query('SELECT role_id, rolename, description, isactive FROM tbl_role WHERE role_id = $1', [req.params.id]);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy vai trò' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy vai trò' });
	}
};

const parseRoleName = (body) => typeof body.rolename === 'string' ? body.rolename.trim() : '';
const parseRoleData = (body) => ({
	rolename: parseRoleName(body),
	description: typeof body.description === 'string' && body.description.trim() ? body.description.trim() : null,
	status: body.status === true || String(body.status) === '1',
});

const createRole = async (req, res) => {
	const data = parseRoleData(req.body);
	if (!data.rolename) return res.status(400).json({ message: 'Tên vai trò không được để trống' });
	try {
		const result = await pool.query(
			'INSERT INTO tbl_role (rolename, description, isactive) VALUES ($1, $2, $3) RETURNING role_id, rolename, description, isactive',
			[data.rolename, data.description, data.status]
		);
		res.status(201).json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		if (err.code === '23505') return res.status(409).json({ message: 'Tên vai trò đã tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi thêm vai trò' });
	}
};

const updateRole = async (req, res) => {
	const data = parseRoleData(req.body);
	if (!data.rolename) return res.status(400).json({ message: 'Tên vai trò không được để trống' });
	try {
		const result = await pool.query(
			'UPDATE tbl_role SET rolename = $1, description = $2, isactive = $3 WHERE role_id = $4 RETURNING role_id, rolename, description, isactive',
			[data.rolename, data.description, data.status, req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy vai trò' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		if (err.code === '23505') return res.status(409).json({ message: 'Tên vai trò đã tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi cập nhật vai trò' });
	}
};

const deleteRole = async (req, res) => {
	try {
		const result = await pool.query('DELETE FROM tbl_role WHERE role_id = $1 RETURNING role_id', [req.params.id]);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy vai trò' });
		res.json({ message: 'Xóa vai trò thành công' });
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') return res.status(409).json({ message: 'Không thể xóa vai trò đang được gán cho tài khoản' });
		res.status(500).json({ message: 'Lỗi Server khi xóa vai trò' });
	}
};

module.exports = { getRoles, getRoleById, createRole, updateRole, deleteRole };
