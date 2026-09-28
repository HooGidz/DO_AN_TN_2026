const pool = require('../db');

const getProductReviews = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT review.productreview_id AS review_id, review.product_id, product.name AS product_name, review.reviewername AS name, review.phone, review.email, review.createddate, review.reviewcontent AS detail, review.reply, review.star, review.isactive FROM tbl_productreview review LEFT JOIN tbl_product product ON product.product_id = review.product_id ORDER BY review.createddate DESC NULLS LAST, review.productreview_id DESC'
		);
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh sách đánh giá' });
	}
};

const getProductReviewById = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT review.productreview_id AS review_id, review.product_id, product.name AS product_name, review.reviewername AS name, review.phone, review.email, review.createddate, review.reviewcontent AS detail, review.reply, review.star, review.isactive FROM tbl_productreview review LEFT JOIN tbl_product product ON product.product_id = review.product_id WHERE review.productreview_id = $1',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy đánh giá' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy thông tin đánh giá' });
	}
};

const parseProductReview = (body) => ({
	productId: Number(body.product_id),
	name: typeof body.name === 'string' ? body.name.trim() : '',
	phone: typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null,
	email: typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null,
	detail: typeof body.detail === 'string' ? body.detail.trim() : '',
	reply: typeof body.reply === 'string' && body.reply.trim() ? body.reply.trim() : null,
	star: body.star === '' || body.star === undefined ? NaN : Number(body.star),
	isActive: body.isactive === true || String(body.isactive) === '1',
});

const validateProductReview = ({ productId, name, email, detail, star }) => {
	if (!Number.isInteger(productId) || productId < 1) return 'Vui lòng chọn sản phẩm';
	if (!name) return 'Tên người đánh giá không được để trống';
	if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Email không hợp lệ';
	if (!detail) return 'Nội dung đánh giá không được để trống';
	if (!Number.isFinite(star) || star < 1 || star > 5) return 'Điểm đánh giá phải từ 1 đến 5';
	return null;
};

const createProductReview = async (req, res) => {
	const review = parseProductReview(req.body);
	const validationError = validateProductReview(review);
	if (validationError) return res.status(400).json({ message: validationError });

	try {
		const result = await pool.query(
			'INSERT INTO tbl_productreview (product_id, reviewername, phone, email, reviewcontent, reply, star, isactive) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING productreview_id AS review_id, product_id, reviewername AS name, phone, email, createddate, reviewcontent AS detail, reply, star, isactive',
			[review.productId, review.name, review.phone, review.email, review.detail, review.reply, review.star, review.isActive]
		);
		res.status(201).json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') return res.status(400).json({ message: 'Sản phẩm đã chọn không tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi thêm đánh giá' });
	}
};

const updateProductReview = async (req, res) => {
	const review = parseProductReview(req.body);
	const validationError = validateProductReview(review);
	if (validationError) return res.status(400).json({ message: validationError });

	try {
		const result = await pool.query(
			'UPDATE tbl_productreview SET product_id = $1, reviewername = $2, phone = $3, email = $4, reviewcontent = $5, reply = $6, star = $7, isactive = $8 WHERE productreview_id = $9 RETURNING productreview_id AS review_id, product_id, reviewername AS name, phone, email, createddate, reviewcontent AS detail, reply, star, isactive',
			[review.productId, review.name, review.phone, review.email, review.detail, review.reply, review.star, review.isActive, req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy đánh giá' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') return res.status(400).json({ message: 'Sản phẩm đã chọn không tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi cập nhật đánh giá' });
	}
};

const deleteProductReview = async (req, res) => {
	try {
		const result = await pool.query(
			'DELETE FROM tbl_productreview WHERE productreview_id = $1 RETURNING productreview_id',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy đánh giá' });
		res.json({ message: 'Xóa đánh giá thành công' });
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi xóa đánh giá' });
	}
};

module.exports = { getProductReviews, getProductReviewById, createProductReview, updateProductReview, deleteProductReview };
