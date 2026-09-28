const pool = require('../../db');

const getBlogComments = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT comment.comment_id, comment.blog_id, blog.title AS blog_title, comment.name, comment.phone, comment.email, comment.createddate, comment.detail, comment.isactive FROM tbl_blogcomment comment LEFT JOIN tbl_blog blog ON blog.blog_id = comment.blog_id ORDER BY comment.createddate DESC NULLS LAST, comment.comment_id DESC'
		);
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh sách bình luận' });
	}
};

const getBlogCommentById = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT comment.comment_id, comment.blog_id, blog.title AS blog_title, comment.name, comment.phone, comment.email, comment.createddate, comment.detail, comment.isactive FROM tbl_blogcomment comment LEFT JOIN tbl_blog blog ON blog.blog_id = comment.blog_id WHERE comment.comment_id = $1',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy bình luận' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy thông tin bình luận' });
	}
};

const parseBlogComment = (body) => ({
	blogId: Number(body.blog_id),
	name: typeof body.name === 'string' ? body.name.trim() : '',
	phone: typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null,
	email: typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null,
	detail: typeof body.detail === 'string' ? body.detail.trim() : '',
	isActive: body.isactive === true || String(body.isactive) === '1',
});

const validateBlogComment = ({ blogId, name, email, detail }) => {
	if (!Number.isInteger(blogId) || blogId < 1) return 'Vui lòng chọn bài viết';
	if (!name) return 'Tên người bình luận không được để trống';
	if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Email không hợp lệ';
	if (!detail) return 'Nội dung bình luận không được để trống';
	return null;
};

const createBlogComment = async (req, res) => {
	const comment = parseBlogComment(req.body);
	const validationError = validateBlogComment(comment);
	if (validationError) return res.status(400).json({ message: validationError });

	try {
		const result = await pool.query(
			'INSERT INTO tbl_blogcomment (blog_id, name, phone, email, detail, isactive) VALUES ($1, $2, $3, $4, $5, $6) RETURNING comment_id, blog_id, name, phone, email, createddate, detail, isactive',
			[comment.blogId, comment.name, comment.phone, comment.email, comment.detail, comment.isActive]
		);
		res.status(201).json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') return res.status(400).json({ message: 'Bài viết đã chọn không tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi thêm bình luận' });
	}
};

const updateBlogComment = async (req, res) => {
	const comment = parseBlogComment(req.body);
	const validationError = validateBlogComment(comment);
	if (validationError) return res.status(400).json({ message: validationError });

	try {
		const result = await pool.query(
			'UPDATE tbl_blogcomment SET blog_id = $1, name = $2, phone = $3, email = $4, detail = $5, isactive = $6 WHERE comment_id = $7 RETURNING comment_id, blog_id, name, phone, email, createddate, detail, isactive',
			[comment.blogId, comment.name, comment.phone, comment.email, comment.detail, comment.isActive, req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy bình luận' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') return res.status(400).json({ message: 'Bài viết đã chọn không tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi cập nhật bình luận' });
	}
};

const deleteBlogComment = async (req, res) => {
	try {
		const result = await pool.query(
			'DELETE FROM tbl_blogcomment WHERE comment_id = $1 RETURNING comment_id',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy bình luận' });
		res.json({ message: 'Xóa bình luận thành công' });
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi xóa bình luận' });
	}
};

module.exports = { getBlogComments, getBlogCommentById, createBlogComment, updateBlogComment, deleteBlogComment };
