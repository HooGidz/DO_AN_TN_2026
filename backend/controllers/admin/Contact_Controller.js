const pool = require('../../db');

const getContacts = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT contact_id, name, phone, email, message, isread, createddate FROM tbl_contact ORDER BY createddate DESC NULLS LAST, contact_id DESC'
		);
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh sách liên hệ' });
	}
};

const getContactById = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT contact_id, name, phone, email, message, isread, createddate FROM tbl_contact WHERE contact_id = $1',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy liên hệ' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy thông tin liên hệ' });
	}
};

const parseContact = (body) => ({
	name: typeof body.name === 'string' ? body.name.trim() : '',
	phone: typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null,
	email: typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null,
	message: typeof body.message === 'string' && body.message.trim() ? body.message.trim() : null,
	isRead: body.isread === true || String(body.isread) === '1',
});

const createContact = async (req, res) => {
	const contact = parseContact(req.body || {});
	if (!contact.name || !contact.phone || !contact.email || !contact.message) {
		return res.status(400).json({
			success: false,
			message: 'Vui lòng điền đầy đủ họ tên, số điện thoại, email và nội dung',
		});
	}
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) {
		return res.status(400).json({ success: false, message: 'Email không hợp lệ' });
	}

	try {
		const result = await pool.query(
			`INSERT INTO tbl_contact (name, phone, email, message, isread, createddate)
			 VALUES ($1, $2, $3, $4, FALSE, CURRENT_TIMESTAMP)
			 RETURNING contact_id, name, phone, email, message, isread, createddate`,
			[contact.name, contact.phone, contact.email, contact.message]
		);
		res.status(201).json({
			success: true,
			message: 'Gửi thông tin liên hệ thành công',
			data: result.rows[0],
		});
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ success: false, message: 'Không thể lưu thông tin liên hệ' });
	}
};

const updateContact = async (req, res) => {
	const contact = parseContact(req.body);
	try {
		const result = await pool.query(
			'UPDATE tbl_contact SET name = $1, phone = $2, email = $3, message = $4, isread = $5, modifieddate = CURRENT_TIMESTAMP WHERE contact_id = $6 RETURNING contact_id, name, phone, email, message, isread, createddate',
			[contact.name || null, contact.phone, contact.email, contact.message, contact.isRead, req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy liên hệ' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi cập nhật liên hệ' });
	}
};

const deleteContact = async (req, res) => {
	try {
		const result = await pool.query('DELETE FROM tbl_contact WHERE contact_id = $1 RETURNING contact_id', [req.params.id]);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy liên hệ' });
		res.json({ message: 'Xóa liên hệ thành công' });
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi xóa liên hệ' });
	}
};

module.exports = { getContacts, getContactById, createContact, updateContact, deleteContact };
