const fs = require('fs');
const path = require('path');
const pool = require('../../db');
const { hashPassword } = require('../../utils/auth');
const avatarDirectory = path.join(__dirname, '..', 'public', 'media', 'account');

const getUsers = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT account_id, username, fullname, phone, email, gender, birthday, role_id, isactive, avatar FROM tbl_account ORDER BY account_id'
		);
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh sách user' });
	}
};

const getUserById = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT account_id, username, fullname, phone, email, gender, birthday, role_id, isactive, avatar FROM tbl_account WHERE account_id = $1',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy user' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy thông tin user' });
	}
};

const getRoles = async (req, res) => {
	try {
		const result = await pool.query('SELECT role_id, rolename FROM tbl_role ORDER BY role_id');
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh sách vai trò' });
	}
};

const parseUserData = (body) => ({
	username: typeof body.username === 'string' ? body.username.trim() : '',
	password: typeof body.password === 'string' ? body.password : '',
	fullname: typeof body.fullname === 'string' ? body.fullname.trim() : '',
	phone: typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null,
	email: typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null,
	gender: typeof body.gender === 'string' && body.gender.trim() ? body.gender.trim() : null,
	birthday: typeof body.birthday === 'string' && body.birthday ? body.birthday : null,
	roleId: body.role_id,
	isActive: body.isactive === true || String(body.isactive) === '1',
});

const validateUserData = (data, isUpdate = false) => {
	if (!data.username) return 'Tên tài khoản không được để trống';
	if (!isUpdate && !data.password) return 'Mật khẩu không được để trống';
	if (!data.fullname) return 'Tên đầy đủ không được để trống';
	if (data.gender && !['Nam', 'Nữ'].includes(data.gender)) return 'Giới tính không hợp lệ';
	if (!Number.isInteger(Number(data.roleId)) || Number(data.roleId) < 1) return 'Vui lòng chọn vai trò hợp lệ';
	return null;
};

const createUser = async (req, res) => {
	try {
		const data = parseUserData(req.body);
		const validationError = validateUserData(data);
		if (validationError) return res.status(400).json({ message: validationError });
		const passwordHash = await hashPassword(data.password);

		const result = await pool.query(
			'INSERT INTO tbl_account (username, password, fullname, phone, email, gender, birthday, role_id, isactive, avatar) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING account_id, username, fullname, phone, email, gender, birthday, role_id, isactive, avatar',
			[data.username, passwordHash, data.fullname, data.phone, data.email, data.gender, data.birthday, Number(data.roleId), data.isActive, req.file ? `/media/account/${req.file.filename}` : null]
		);
		res.status(201).json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		if (err.code === '23505') return res.status(409).json({ message: 'Tên tài khoản đã tồn tại' });
		if (err.code === '23503') return res.status(400).json({ message: 'Vai trò không tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi thêm user' });
	}
};

const updateUser = async (req, res) => {
	try {
		const data = parseUserData(req.body);
		const validationError = validateUserData(data, true);
		if (validationError) return res.status(400).json({ message: validationError });
		const passwordHash = data.password ? await hashPassword(data.password) : '';
		const current = await pool.query('SELECT avatar FROM tbl_account WHERE account_id = $1', [req.params.id]);
		if (current.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy user' });

		const result = await pool.query(
			'UPDATE tbl_account SET username = $1, password = CASE WHEN $2 = \'\' THEN password ELSE $2 END, fullname = $3, phone = $4, email = $5, gender = $6, birthday = $7, role_id = $8, isactive = $9, avatar = COALESCE($10, avatar) WHERE account_id = $11 RETURNING account_id, username, fullname, phone, email, gender, birthday, role_id, isactive, avatar',
			[data.username, passwordHash, data.fullname, data.phone, data.email, data.gender, data.birthday, Number(data.roleId), data.isActive, req.file ? `/media/account/${req.file.filename}` : null, req.params.id]
		);
		if (req.file && current.rows[0].avatar) {
			const oldAvatarPath = path.join(avatarDirectory, path.basename(current.rows[0].avatar));
			if (oldAvatarPath !== path.join(avatarDirectory, req.file.filename) && fs.existsSync(oldAvatarPath)) fs.unlinkSync(oldAvatarPath);
		}
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		if (err.code === '23505') return res.status(409).json({ message: 'Tên tài khoản đã tồn tại' });
		if (err.code === '23503') return res.status(400).json({ message: 'Vai trò không tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi cập nhật user' });
	}
};

const deleteUser = async (req, res) => {
	try {
		const result = await pool.query(
			'DELETE FROM tbl_account WHERE account_id = $1 RETURNING account_id, avatar',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy user' });
		if (result.rows[0].avatar) {
			const avatarPath = path.join(avatarDirectory, path.basename(result.rows[0].avatar));
			if (fs.existsSync(avatarPath)) fs.unlinkSync(avatarPath);
		}
		res.json({ message: 'Xoá user thành công' });
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') return res.status(409).json({ message: 'Không thể xoá user đang được sử dụng' });
		res.status(500).json({ message: 'Lỗi Server khi xoá user' });
	}
};

module.exports = { getUsers, getUserById, getRoles, createUser, updateUser, deleteUser };
