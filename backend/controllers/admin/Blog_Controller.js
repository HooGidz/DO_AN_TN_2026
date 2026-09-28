const fs = require('fs');
const path = require('path');
const pool = require('../../db');
const slugify = require('../../utils/slugify');

const uploadDirectory = path.join(__dirname, '..', 'public', 'media', 'blog');

const getBlogs = async (req, res) => {
	try {
		const result = await pool.query('SELECT * FROM tbl_blog ORDER BY blog_id DESC');
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy bài viết' });
	}
};

const getBlogById = async (req, res) => {
	try {
		const result = await pool.query('SELECT * FROM tbl_blog WHERE blog_id = $1', [req.params.id]);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy bài viết' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy bài viết' });
	}
};

const parseBlogData = (body) => ({
	title: typeof body.title === 'string' ? body.title.trim() : '',
	description: typeof body.description === 'string' && body.description.trim() ? body.description.trim() : null,
	detail: typeof body.detail === 'string' ? body.detail.trim() : '',
	isActive: body.isactive === true || String(body.isactive) === '1',
});

const validateBlogData = ({ title, detail }) => {
	if (!title) return 'Tiêu đề bài viết không được để trống';
	if (!detail) return 'Nội dung bài viết không được để trống';
	return null;
};

const removeImage = (image) => {
	if (!image) return;
	const imagePath = path.join(uploadDirectory, path.basename(image));
	if (fs.existsSync(imagePath)) fs.unlinkSync(imagePath);
};

const createBlog = async (req, res) => {
	try {
		const data = parseBlogData(req.body);
		const validationError = validateBlogData(data);
		if (validationError) return res.status(400).json({ message: validationError });

		const image = req.file ? `/media/blog/${req.file.filename}` : null;
		const result = await pool.query(
			'INSERT INTO tbl_blog (title, alias, image, description, detail, isactive) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
			[data.title, slugify(data.title), image, data.description, data.detail, data.isActive]
		);
		res.status(201).json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi thêm bài viết' });
	}
};

const updateBlog = async (req, res) => {
	try {
		const data = parseBlogData(req.body);
		const validationError = validateBlogData(data);
		if (validationError) return res.status(400).json({ message: validationError });

		const current = await pool.query('SELECT image FROM tbl_blog WHERE blog_id = $1', [req.params.id]);
		if (current.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy bài viết' });

		const image = req.file ? `/media/blog/${req.file.filename}` : current.rows[0].image;
		const result = await pool.query(
			'UPDATE tbl_blog SET title = $1, alias = $2, image = $3, description = $4, detail = $5, isactive = $6, modifieddate = CURRENT_TIMESTAMP WHERE blog_id = $7 RETURNING *',
			[data.title, slugify(data.title), image, data.description, data.detail, data.isActive, req.params.id]
		);
		if (req.file && current.rows[0].image !== image) removeImage(current.rows[0].image);
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi cập nhật bài viết' });
	}
};

const deleteBlog = async (req, res) => {
	try {
		const result = await pool.query('DELETE FROM tbl_blog WHERE blog_id = $1 RETURNING image', [req.params.id]);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy bài viết' });
		removeImage(result.rows[0].image);
		res.json({ message: 'Xóa bài viết thành công' });
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi xóa bài viết' });
	}
};

module.exports = { getBlogs, getBlogById, createBlog, updateBlog, deleteBlog };
