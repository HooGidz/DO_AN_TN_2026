const fs = require('fs');
const path = require('path');
const pool = require('../../db');
const slugify = require('../../utils/slugify');

const uploadDirectory = path.join(__dirname, '..', '..', 'public', 'media');
const productDirectory = path.join(uploadDirectory, 'products');
const legacyUploadDirectories = [
	path.join(uploadDirectory, 'products'),
	path.join(__dirname, '..', '..', 'routes', 'public', 'media', 'products'),
];
const isEnabled = (value) => value === true || ['1', 'true'].includes(String(value).toLowerCase());

const removeProductImage = (imagePath) => {
	if (!imagePath) return;
	const filename = path.basename(imagePath);
	[uploadDirectory, productDirectory, ...legacyUploadDirectories].forEach((directory) => {
		fs.unlink(path.join(directory, filename), (err) => {
			if (err && err.code !== 'ENOENT') console.error(err.message);
		});
	});
};

const removeUploadedFile = (file) => {
	if (!file) return;
	fs.unlink(file.path, (err) => {
		if (err && err.code !== 'ENOENT') console.error(`Không thể dọn ảnh sản phẩm: ${err.message}`);
	});
};

const uploadedFiles = (req) => [
	req.file,
	...(req.files?.detail_images || []),
	...(req.files?.sub_images || []),
].filter(Boolean);

const removeUploadedFiles = (req) => uploadedFiles(req).forEach(removeUploadedFile);

const resolveDetailImages = (detail, files) => {
	const referenced = new Set();
	let invalidPlaceholder = false;
	const resolved = (detail || '').replace(/__PRODUCT_DETAIL_IMAGE_(\d+)__/g, (placeholder, indexText) => {
		const index = Number(indexText);
		if (!files[index]) {
			invalidPlaceholder = true;
			return placeholder;
		}
		referenced.add(index);
		return `/media/product-details/${files[index].filename}`;
	});

	if (invalidPlaceholder || referenced.size !== files.length) {
		const error = new Error('Ảnh trong nội dung không hợp lệ');
		error.code = 'INVALID_DETAIL_IMAGES';
		throw error;
	}
	return resolved;
};

const resolveProductRichTextImages = (data, files) => {
	const referenced = new Set();
	let invalidPlaceholder = false;
	const fields = ['detail', 'ingredients', 'usageguide'];
	const resolvedData = { ...data };

	fields.forEach((field) => {
		resolvedData[field] = (data[field] || '').replace(/__PRODUCT_DETAIL_IMAGE_(\d+)__/g, (placeholder, indexText) => {
			const index = Number(indexText);
			if (!files[index]) {
				invalidPlaceholder = true;
				return placeholder;
			}
			referenced.add(index);
			return `/media/product-details/${files[index].filename}`;
		});
	});

	if (invalidPlaceholder || referenced.size !== files.length) {
		const error = new Error('Ảnh trong nội dung không hợp lệ');
		error.code = 'INVALID_DETAIL_IMAGES';
		throw error;
	}
	return resolvedData;
};

const localDetailImages = (detail) => [
	...new Set((detail || '').match(/\/media\/product-details\/[a-zA-Z0-9._-]+/g) || []),
];

const removeUnusedDetailImages = (oldDetail, newDetail) => {
	const retained = new Set(localDetailImages(newDetail));
	localDetailImages(oldDetail).filter((image) => !retained.has(image)).forEach((image) => {
		const filename = path.basename(image);
		fs.unlink(path.join(uploadDirectory, 'product-details', filename), (err) => {
			if (err && err.code !== 'ENOENT') console.error(`Không thể dọn ảnh nội dung sản phẩm: ${err.message}`);
		});
	});
};

const productSelect = `SELECT product.*, provider.providername, brand.brandname,
	COALESCE(category_data.category_ids, ARRAY[]::integer[]) AS category_ids,
	COALESCE(category_data.categorynames, '') AS categorynames
	FROM tbl_product product
	LEFT JOIN tbl_provider provider ON provider.provider_id = product.provider_id
	LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id
	LEFT JOIN LATERAL (
		SELECT ARRAY_AGG(mapping.category_id ORDER BY category.categoryname, mapping.category_id) AS category_ids,
			STRING_AGG(category.categoryname, ', ' ORDER BY category.categoryname, mapping.category_id) AS categorynames
		FROM tbl_product_category_mapping mapping
		JOIN tbl_productcategory category ON category.category_id = mapping.category_id
		WHERE mapping.product_id = product.product_id
	) category_data ON TRUE`;

const getProducts = async (req, res) => {
	try {
		const result = await pool.query(
			`${productSelect} ORDER BY product.product_id DESC`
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
			`${productSelect} WHERE product.product_id = $1`,
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy sản phẩm' });
		const product = result.rows[0];

		const subImagesResult = await pool.query(
			'SELECT image_id, imageurl, isactive FROM tbl_productimage WHERE product_id = $1 AND isactive = TRUE ORDER BY image_id ASC',
			[req.params.id]
		);
		product.sub_images = subImagesResult.rows;

		res.json(product);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy sản phẩm' });
	}
};

const parseCategoryIds = (value) => {
	if (value === undefined || value === null || value === '') return [];
	if (Array.isArray(value)) return value.map(Number);
	if (typeof value !== 'string') return [NaN];
	try {
		const parsed = JSON.parse(value);
		if (Array.isArray(parsed)) return parsed.map(Number);
	} catch {
		return value.split(',').map((id) => Number(id.trim()));
	}
	return [NaN];
};

const parseNumericArray = (value) => {
	if (value === undefined || value === null || value === '') return [];
	if (Array.isArray(value)) return value.map(Number);
	if (typeof value !== 'string') return [];
	try {
		const parsed = JSON.parse(value);
		if (Array.isArray(parsed)) return parsed.map(Number);
	} catch {
		return value.split(',').map((id) => Number(id.trim())).filter(Number.isFinite);
	}
	return [];
};

const parseProductData = (body) => ({
	name: typeof body.name === 'string' ? body.name.trim() : '',
	englishname: typeof body.englishname === 'string' ? body.englishname.trim() || null : null,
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
	categoryIds: [...new Set(parseCategoryIds(body.category_ids ?? body.category_id))],
	providerId: body.provider_id === '' || body.provider_id === undefined ? null : Number(body.provider_id),
	isNew: isEnabled(body.isnew),
	isBestSeller: isEnabled(body.isbestseller),
	isActive: isEnabled(body.isactive),
	deletedSubImageIds: parseNumericArray(body.deleted_sub_image_ids),
});

const validateProductData = (data) => {
	if (!data.name) return 'Tên sản phẩm không được để trống';
	if (!Number.isFinite(data.price) || data.price < 0) return 'Giá sản phẩm phải là số không âm';
	if (data.priceSale !== null && (!Number.isFinite(data.priceSale) || data.priceSale < 0)) return 'Giá khuyến mãi không hợp lệ';
	if (!Number.isInteger(data.quantity) || data.quantity < 0) return 'Số lượng phải là số nguyên không âm';
	if (!Number.isFinite(data.star) || data.star < 0 || data.star > 5) return 'Điểm đánh giá phải từ 0 đến 5';
	if (data.categoryIds.length === 0 || data.categoryIds.some((id) => !Number.isInteger(id) || id < 1)) return 'Vui lòng chọn ít nhất một danh mục sản phẩm hợp lệ';
	if (!Number.isInteger(data.providerId) || data.providerId < 1) return 'Vui lòng chọn nhà cung cấp hợp lệ';
	if (data.brandId !== null && (!Number.isInteger(data.brandId) || data.brandId < 1)) return 'Thương hiệu không hợp lệ';
	return null;
};

const createProduct = async (req, res) => {
	let client;
	try {
		const data = parseProductData(req.body);
		const detailImages = req.files?.detail_images || [];
		Object.assign(data, resolveProductRichTextImages(data, detailImages));
		const validationError = validateProductData(data);
		if (validationError) {
			removeUploadedFiles(req);
			return res.status(400).json({ message: validationError });
		}
		if (!req.file) {
			removeUploadedFiles(req);
			return res.status(400).json({ message: 'Vui lòng chọn ảnh sản phẩm' });
		}

		client = await pool.connect();
		await client.query('BEGIN');
		const result = await client.query(
			'INSERT INTO tbl_product (name, englishname, alias, sku, barcode, size, skintype, ingredients, origin, expirydate, productfunction, usageguide, description, detail, imagemain, price, pricesale, quantity, unit, provider_id, isnew, isbestseller, isactive, star, brand_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25) RETURNING product_id',
			[data.name, data.englishname, slugify(data.name), data.sku, data.barcode, data.size, data.skintype, data.ingredients, data.origin, data.expirydate, data.productfunction, data.usageguide, data.description, data.detail, `/media/products/${req.file.filename}`, data.price, data.priceSale, data.quantity, data.unit, data.providerId, data.isNew, data.isBestSeller, data.isActive, data.star, data.brandId]
		);
		const productId = result.rows[0].product_id;
		await client.query(
			'INSERT INTO tbl_product_category_mapping (product_id, category_id) SELECT $1, selected.category_id FROM UNNEST($2::integer[]) AS selected(category_id)',
			[productId, data.categoryIds]
		);

		const subImages = req.files?.sub_images || [];
		for (const file of subImages) {
			await client.query(
				'INSERT INTO tbl_productimage (product_id, imageurl, isactive) VALUES ($1, $2, TRUE)',
				[productId, `/media/products/${file.filename}`]
			);
		}

		const product = await client.query(`${productSelect} WHERE product.product_id = $1`, [productId]);
		await client.query('COMMIT');
		res.status(201).json(product.rows[0]);
	} catch (err) {
		if (client) await client.query('ROLLBACK').catch((rollbackError) => console.error(rollbackError.message));
		removeUploadedFiles(req);
		console.error(err.message);
		if (err.code === 'INVALID_DETAIL_IMAGES') return res.status(400).json({ message: err.message });
		if (err.code === '23503') return res.status(400).json({ message: 'Danh mục, nhà cung cấp hoặc thương hiệu không tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi thêm sản phẩm' });
	} finally {
		if (client) client.release();
	}
};

const updateProduct = async (req, res) => {
	let client;
	try {
		const data = parseProductData(req.body);
		const detailImages = req.files?.detail_images || [];
		Object.assign(data, resolveProductRichTextImages(data, detailImages));
		const validationError = validateProductData(data);
		if (validationError) {
			removeUploadedFiles(req);
			return res.status(400).json({ message: validationError });
		}

		client = await pool.connect();
		await client.query('BEGIN');
		const current = await client.query('SELECT imagemain, detail FROM tbl_product WHERE product_id = $1', [req.params.id]);
		if (current.rows.length === 0) {
			await client.query('ROLLBACK');
			removeUploadedFiles(req);
			return res.status(404).json({ message: 'Không tìm thấy sản phẩm' });
		}

		const image = req.file ? `/media/products/${req.file.filename}` : current.rows[0].imagemain;
		await client.query(
			'UPDATE tbl_product SET name = $1, englishname = $2, alias = $3, sku = $4, barcode = $5, size = $6, skintype = $7, ingredients = $8, origin = $9, expirydate = $10, productfunction = $11, usageguide = $12, description = $13, detail = $14, imagemain = $15, price = $16, pricesale = $17, quantity = $18, unit = $19, provider_id = $20, isnew = $21, isbestseller = $22, isactive = $23, star = $24, brand_id = $25, updatedat = CURRENT_TIMESTAMP WHERE product_id = $26',
			[data.name, data.englishname, slugify(data.name), data.sku, data.barcode, data.size, data.skintype, data.ingredients, data.origin, data.expirydate, data.productfunction, data.usageguide, data.description, data.detail, image, data.price, data.priceSale, data.quantity, data.unit, data.providerId, data.isNew, data.isBestSeller, data.isActive, data.star, data.brandId, req.params.id]
		);
		await client.query('DELETE FROM tbl_product_category_mapping WHERE product_id = $1', [req.params.id]);
		await client.query(
			'INSERT INTO tbl_product_category_mapping (product_id, category_id) SELECT $1, selected.category_id FROM UNNEST($2::integer[]) AS selected(category_id)',
			[req.params.id, data.categoryIds]
		);

		if (data.deletedSubImageIds.length > 0) {
			const deletedImgs = await client.query(
				'DELETE FROM tbl_productimage WHERE product_id = $1 AND image_id = ANY($2::integer[]) RETURNING imageurl',
				[req.params.id, data.deletedSubImageIds]
			);
			deletedImgs.rows.forEach((row) => removeProductImage(row.imageurl));
		}

		const subImages = req.files?.sub_images || [];
		for (const file of subImages) {
			await client.query(
				'INSERT INTO tbl_productimage (product_id, imageurl, isactive) VALUES ($1, $2, TRUE)',
				[req.params.id, `/media/products/${file.filename}`]
			);
		}

		const product = await client.query(`${productSelect} WHERE product.product_id = $1`, [req.params.id]);
		await client.query('COMMIT');

		if (req.file && current.rows[0].imagemain) removeProductImage(current.rows[0].imagemain);
		removeUnusedDetailImages(current.rows[0].detail, data.detail);
		res.json(product.rows[0]);
	} catch (err) {
		if (client) await client.query('ROLLBACK').catch((rollbackError) => console.error(rollbackError.message));
		removeUploadedFiles(req);
		console.error(err.message);
		if (err.code === 'INVALID_DETAIL_IMAGES') return res.status(400).json({ message: err.message });
		if (err.code === '23503') return res.status(400).json({ message: 'Danh mục, nhà cung cấp hoặc thương hiệu không tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi cập nhật sản phẩm' });
	} finally {
		if (client) client.release();
	}
};

const deleteProduct = async (req, res) => {
	try {
		const subImagesResult = await pool.query('SELECT imageurl FROM tbl_productimage WHERE product_id = $1', [req.params.id]);
		subImagesResult.rows.forEach((row) => removeProductImage(row.imageurl));
		await pool.query('DELETE FROM tbl_productimage WHERE product_id = $1', [req.params.id]);

		const result = await pool.query('DELETE FROM tbl_product WHERE product_id = $1 RETURNING imagemain, detail', [req.params.id]);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy sản phẩm' });

		removeProductImage(result.rows[0].imagemain);
		removeUnusedDetailImages(result.rows[0].detail, '');
		res.json({ message: 'Xóa sản phẩm thành công' });
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') return res.status(409).json({ message: 'Không thể xóa sản phẩm đang được sử dụng trong đơn hàng' });
		res.status(500).json({ message: 'Lỗi Server khi xóa sản phẩm' });
	}
};

module.exports = { getProducts, getProductById, createProduct, updateProduct, deleteProduct };
