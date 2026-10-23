const fs = require('fs');
const path = require('path');
const pool = require('../../db');
const uploadDirectory = path.join(__dirname, '..', '..', 'public', 'media', 'product-reviews');

const removeUploadedFile = (file) => {
	if (!file) return;
	const filePath = path.join(uploadDirectory, path.basename(file.filename));
	try {
		if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
	} catch (err) {
		console.error('Không thể dọn ảnh upload:', err.message);
	}
};

const removeReviewImage = (imagePath) => {
	if (typeof imagePath !== 'string' || !imagePath.startsWith('/media/product-reviews/')) return;
	const filePath = path.join(uploadDirectory, path.basename(imagePath));
	try {
		if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
	} catch (err) {
		console.error('Không thể dọn ảnh đánh giá:', err.message);
	}
};

const getProductReviewOptions = async (req, res) => {
	try {
		const [products, accounts, orders] = await Promise.all([
			pool.query('SELECT product_id, name FROM tbl_product ORDER BY name'),
			pool.query('SELECT account_id, username, fullname FROM tbl_account ORDER BY fullname NULLS LAST, username'),
			pool.query('SELECT order_id, customername, createddate FROM tbl_order ORDER BY createddate DESC NULLS LAST, order_id DESC'),
		]);
		res.json({ products: products.rows, accounts: accounts.rows, orders: orders.rows });
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy dữ liệu lựa chọn đánh giá' });
	}
};

const getProductReviews = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT review.*, product.name AS product_name, account.fullname AS account_fullname, account.username AS account_username, purchase.customername AS order_customername FROM tbl_productreview review LEFT JOIN tbl_product product ON product.product_id = review.product_id LEFT JOIN tbl_account account ON account.account_id = review.account_id LEFT JOIN tbl_order purchase ON purchase.order_id = review.order_id ORDER BY review.createddate DESC NULLS LAST, review.productreview_id DESC'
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
			'SELECT review.*, product.name AS product_name, account.fullname AS account_fullname, account.username AS account_username, purchase.customername AS order_customername FROM tbl_productreview review LEFT JOIN tbl_product product ON product.product_id = review.product_id LEFT JOIN tbl_account account ON account.account_id = review.account_id LEFT JOIN tbl_order purchase ON purchase.order_id = review.order_id WHERE review.productreview_id = $1',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy đánh giá' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy thông tin đánh giá' });
	}
};

const parseNullableId = (value) => value === '' || value === null || value === undefined ? null : Number(value);
const parseBoolean = (value, defaultValue = false) => {
	if (value === undefined) return defaultValue;
	return value === true || ['1', 'true'].includes(String(value).toLowerCase());
};

const parseProductReview = (body) => ({
	productId: parseNullableId(body.product_id),
	accountId: parseNullableId(body.account_id),
	orderId: parseNullableId(body.order_id),
	name: typeof body.reviewername === 'string' && body.reviewername.trim() ? body.reviewername.trim() : null,
	phone: typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null,
	email: typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null,
	createdDate: typeof body.createddate === 'string' && body.createddate.trim() ? body.createddate.trim() : null,
	content: typeof body.reviewcontent === 'string' && body.reviewcontent.trim() ? body.reviewcontent.trim() : null,
	isVerifiedPurchase: body.isverifiedpurchase === '' || body.isverifiedpurchase === null
		? null
		: parseBoolean(body.isverifiedpurchase),
	reply: typeof body.reply === 'string' && body.reply.trim() ? body.reply.trim() : null,
	star: body.star === '' || body.star === null || body.star === undefined ? null : Number(body.star),
	isActive: parseBoolean(body.isactive, true),
});

const validateProductReview = ({ productId, accountId, orderId, email, createdDate, star }) => {
	for (const [label, id] of [['Sản phẩm', productId], ['Tài khoản', accountId], ['Đơn hàng', orderId]]) {
		if (id !== null && (!Number.isInteger(id) || id < 1)) return `${label} không hợp lệ`;
	}
	if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Email không hợp lệ';
	if (createdDate && Number.isNaN(Date.parse(createdDate))) return 'Ngày tạo không hợp lệ';
	if (star !== null && (!Number.isInteger(star) || star < 1 || star > 5)) return 'Điểm đánh giá phải là số nguyên từ 1 đến 5';
	return null;
};

const createProductReview = async (req, res) => {
	const review = parseProductReview(req.body);
	const validationError = validateProductReview(review);
	if (validationError) {
		removeUploadedFile(req.file);
		return res.status(400).json({ message: validationError });
	}

	try {
		const accountId = req.user?.account_id ?? review.accountId;
		const result = await pool.query(
			'INSERT INTO tbl_productreview (product_id, account_id, order_id, reviewername, phone, email, createddate, reviewcontent, images, isverifiedpurchase, reply, replydate, star, isactive) VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::timestamp, CURRENT_TIMESTAMP), $8, $9, $10, $11, CASE WHEN NULLIF(BTRIM($11), \'\') IS NULL THEN NULL ELSE CURRENT_TIMESTAMP END, $12, $13) RETURNING *',
			[review.productId, accountId, review.orderId, review.name, review.phone, review.email, review.createdDate, review.content, req.file ? `/media/product-reviews/${req.file.filename}` : null, review.isVerifiedPurchase, review.reply, review.star, review.isActive]
		);
		res.status(201).json(result.rows[0]);
	} catch (err) {
		removeUploadedFile(req.file);
		console.error(err.message);
		if (err.code === '23503') return res.status(400).json({ message: 'Sản phẩm, tài khoản hoặc đơn hàng đã chọn không tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi thêm đánh giá' });
	}
};

const updateProductReview = async (req, res) => {
	const review = parseProductReview(req.body);
	const validationError = validateProductReview(review);
	if (validationError) {
		removeUploadedFile(req.file);
		return res.status(400).json({ message: validationError });
	}

	try {
		const current = await pool.query('SELECT images FROM tbl_productreview WHERE productreview_id = $1', [req.params.id]);
		if (current.rows.length === 0) {
			removeUploadedFile(req.file);
			return res.status(404).json({ message: 'Không tìm thấy đánh giá' });
		}
		const removeImage = ['1', 'true'].includes(String(req.body.remove_image).toLowerCase());
		const imagePath = req.file
			? `/media/product-reviews/${req.file.filename}`
			: removeImage ? null : current.rows[0].images;
		const result = await pool.query(
			'UPDATE tbl_productreview SET product_id = $1, account_id = $2, order_id = $3, reviewername = $4, phone = $5, email = $6, createddate = $7::timestamp, reviewcontent = $8, images = $9, isverifiedpurchase = $10, reply = $11, replydate = CASE WHEN NULLIF(BTRIM($11), \'\') IS NULL THEN NULL ELSE CURRENT_TIMESTAMP END, star = $12, isactive = $13 WHERE productreview_id = $14 RETURNING *',
			[review.productId, review.accountId, review.orderId, review.name, review.phone, review.email, review.createdDate, review.content, imagePath, review.isVerifiedPurchase, review.reply, review.star, review.isActive, req.params.id]
		);
		if (req.file || removeImage) removeReviewImage(current.rows[0].images);
		res.json(result.rows[0]);
	} catch (err) {
		removeUploadedFile(req.file);
		console.error(err.message);
		if (err.code === '23503') return res.status(400).json({ message: 'Sản phẩm, tài khoản hoặc đơn hàng đã chọn không tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi cập nhật đánh giá' });
	}
};

const deleteProductReview = async (req, res) => {
	try {
		const result = await pool.query(
			'DELETE FROM tbl_productreview WHERE productreview_id = $1 RETURNING productreview_id, images',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy đánh giá' });
		removeReviewImage(result.rows[0].images);
		res.json({ message: 'Xóa đánh giá thành công' });
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi xóa đánh giá' });
	}
};

module.exports = { getProductReviewOptions, getProductReviews, getProductReviewById, createProductReview, updateProductReview, deleteProductReview };
