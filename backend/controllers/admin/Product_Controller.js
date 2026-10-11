const fs = require('fs');
const path = require('path');
const pool = require('../../db');
const slugify = require('../../utils/slugify');

const uploadDirectory = path.join(__dirname, '..', '..', 'public', 'media');
const legacyUploadDirectories = [
	path.join(uploadDirectory, 'products'),
	path.join(__dirname, '..', '..', 'routes', 'public', 'media', 'products'),
];
const isEnabled = (value) => value === true || ['1', 'true'].includes(String(value).toLowerCase());

const removeProductImage = (imagePath) => {
	if (!imagePath) return;
	const filename = path.basename(imagePath);
	[uploadDirectory, ...legacyUploadDirectories].forEach((directory) => {
		fs.unlink(path.join(directory, filename), (err) => {
			if (err && err.code !== 'ENOENT') console.error(err.message);
		});
	});
};

const getProducts = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT product.*, category.categoryname, provider.providername, brand.brandname FROM tbl_product product LEFT JOIN tbl_productcategory category ON category.category_id = product.category_id LEFT JOIN tbl_provider provider ON provider.provider_id = product.provider_id LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id ORDER BY product.product_id DESC'
		);
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh sách sản phẩm' });
	}
};

const getProductById = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT product.*, brand.brandname FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id WHERE product.product_id = $1',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy sản phẩm' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy sản phẩm' });
	}
};

const parseProductData = (body) => ({
	name: typeof body.name === 'string' ? body.name.trim() : '',
	brandId: body.brand_id === '' || body.brand_id === undefined || body.brand_id === null ? null : Number(body.brand_id),
	sku: body.sku?.trim() || null,
	barcode: body.barcode?.trim() || null,
	size: body.size?.trim() || null,
	skintype: body.skintype?.trim() || null,
	ingredients: body.ingredients?.trim() || null,
	origin: body.origin?.trim() || null,
	expirydate: body.expirydate?.trim() || null,
	productfunction: body.productfunction?.trim() || null,
	usageguide: body.usageguide?.trim() || null,
	description: body.description?.trim() || null,
	detail: body.detail?.trim() || null,
	price: body.price === '' || body.price === undefined ? NaN : Number(body.price),
	priceSale: body.pricesale === '' || body.pricesale === undefined ? null : Number(body.pricesale),
	quantity: body.quantity === '' || body.quantity === undefined ? NaN : Number(body.quantity),
	star: body.star === '' || body.star === undefined ? 0 : Number(body.star),
	unit: body.unit?.trim() || null,
	categoryId: Number(body.category_id),
	providerId: body.provider_id === '' || body.provider_id === undefined ? null : Number(body.provider_id),
	isNew: isEnabled(body.isnew),
	isBestSeller: isEnabled(body.isbestseller),
	isActive: isEnabled(body.isactive),
});

const validateProductData = (data) => {
	if (!data.name) return 'Tên sản phẩm không được để trống';
	if (!Number.isFinite(data.price) || data.price < 0) return 'Giá sản phẩm phải là số không âm';
	if (data.priceSale !== null && (!Number.isFinite(data.priceSale) || data.priceSale < 0)) return 'Giá khuyến mãi không hợp lệ';
	if (!Number.isInteger(data.quantity) || data.quantity < 0) return 'Số lượng phải là số nguyên không âm';
	if (!Number.isFinite(data.star) || data.star < 0 || data.star > 5) return 'Điểm đánh giá phải từ 0 đến 5';
	if (!Number.isInteger(data.categoryId) || data.categoryId < 1) return 'Vui lòng chọn danh mục sản phẩm';
	if (data.providerId !== null && (!Number.isInteger(data.providerId) || data.providerId < 1)) return 'Nhà cung cấp không hợp lệ';
	if (data.brandId !== null && (!Number.isInteger(data.brandId) || data.brandId < 1)) return 'Thương hiệu không hợp lệ';
	return null;
};

const createProduct = async (req, res) => {
	try {
		const data = parseProductData(req.body);
		const validationError = validateProductData(data);
		if (validationError) return res.status(400).json({ message: validationError });
		if (!req.file) return res.status(400).json({ message: 'Vui lòng chọn ảnh sản phẩm' });

		const result = await pool.query(
			'INSERT INTO tbl_product (name, alias, sku, barcode, size, skintype, ingredients, origin, expirydate, productfunction, usageguide, description, detail, imagemain, price, pricesale, quantity, unit, category_id, provider_id, isnew, isbestseller, isactive, star, brand_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25) RETURNING *',
			[data.name, slugify(data.name), data.sku, data.barcode, data.size, data.skintype, data.ingredients, data.origin, data.expirydate, data.productfunction, data.usageguide, data.description, data.detail, `/media/${req.file.filename}`, data.price, data.priceSale, data.quantity, data.unit, data.categoryId, data.providerId, data.isNew, data.isBestSeller, data.isActive, data.star, data.brandId]
		);
		res.status(201).json(result.rows[0]);
	} catch (err) {
		if (req.file) fs.unlink(path.join(uploadDirectory, req.file.filename), () => {});
		console.error(err.message);
		if (err.code === '23503') return res.status(400).json({ message: 'Danh mục, nhà cung cấp hoặc thương hiệu không tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi thêm sản phẩm' });
	}
};

const updateProduct = async (req, res) => {
	try {
		const data = parseProductData(req.body);
		const validationError = validateProductData(data);
		if (validationError) return res.status(400).json({ message: validationError });

		const current = await pool.query('SELECT imagemain FROM tbl_product WHERE product_id = $1', [req.params.id]);
		if (current.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy sản phẩm' });

		const image = req.file ? `/media/${req.file.filename}` : current.rows[0].imagemain;
		const result = await pool.query(
			'UPDATE tbl_product SET name = $1, alias = $2, sku = $3, barcode = $4, size = $5, skintype = $6, ingredients = $7, origin = $8, expirydate = $9, productfunction = $10, usageguide = $11, description = $12, detail = $13, imagemain = $14, price = $15, pricesale = $16, quantity = $17, unit = $18, category_id = $19, provider_id = $20, isnew = $21, isbestseller = $22, isactive = $23, star = $24, brand_id = $25, updatedat = CURRENT_TIMESTAMP WHERE product_id = $26 RETURNING *',
			[data.name, slugify(data.name), data.sku, data.barcode, data.size, data.skintype, data.ingredients, data.origin, data.expirydate, data.productfunction, data.usageguide, data.description, data.detail, image, data.price, data.priceSale, data.quantity, data.unit, data.categoryId, data.providerId, data.isNew, data.isBestSeller, data.isActive, data.star, data.brandId, req.params.id]
		);

		if (req.file && current.rows[0].imagemain) removeProductImage(current.rows[0].imagemain);
		res.json(result.rows[0]);
	} catch (err) {
		if (req.file) fs.unlink(path.join(uploadDirectory, req.file.filename), () => {});
		console.error(err.message);
		if (err.code === '23503') return res.status(400).json({ message: 'Danh mục, nhà cung cấp hoặc thương hiệu không tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi cập nhật sản phẩm' });
	}
};

const deleteProduct = async (req, res) => {
	try {
		const result = await pool.query('DELETE FROM tbl_product WHERE product_id = $1 RETURNING imagemain', [req.params.id]);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy sản phẩm' });

		removeProductImage(result.rows[0].imagemain);
		res.json({ message: 'Xóa sản phẩm thành công' });
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') return res.status(409).json({ message: 'Không thể xóa sản phẩm đang được sử dụng trong đơn hàng' });
		res.status(500).json({ message: 'Lỗi Server khi xóa sản phẩm' });
	}
};

module.exports = { getProducts, getProductById, createProduct, updateProduct, deleteProduct };
