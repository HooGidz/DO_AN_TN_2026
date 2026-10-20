const fs = require('fs');
const path = require('path');
const pool = require('../../db');
const slugify = require('../../utils/slugify');

const uploadDirectory = path.join(__dirname, '..', '..', 'public', 'media', 'brands');

const getUploadedBrandFiles = (req) => (
	Object.values(req.files || {}).flat().filter(Boolean)
);

const removeUploadedFiles = (files) => {
	files.forEach((file) => {
		fs.unlink(file.path, (err) => {
			if (err && err.code !== 'ENOENT') console.error(`Không thể dọn ảnh thương hiệu: ${err.message}`);
		});
	});
};

const removeBrandImages = (images) => {
	[...new Set(images.filter(Boolean))].forEach((image) => {
		const imagePath = path.join(uploadDirectory, path.basename(image));
		fs.unlink(imagePath, (err) => {
			if (err && err.code !== 'ENOENT') console.error(`Không thể xóa ảnh thương hiệu: ${err.message}`);
		});
	});
};

const isEnabled = (value, defaultValue = true) => {
	if (value === undefined || value === null || value === '') return defaultValue;
	return value === true || ['1', 'true'].includes(String(value).toLowerCase());
};

const parseBrandData = (body) => ({
	name: typeof body.brandname === 'string' ? body.brandname.trim() : '',
	description: typeof body.description === 'string' && body.description.trim() ? body.description.trim() : null,
	isActive: isEnabled(body.isactive),
	isFeatured: isEnabled(body.isfeatured, false),
	removeLogo: ['1', 'true'].includes(String(body.remove_logo).toLowerCase()),
	removeBrandProductImage: ['1', 'true'].includes(String(body.remove_brandproductimage).toLowerCase()),
	removeBanner: ['1', 'true'].includes(String(body.remove_banner).toLowerCase()),
});

const getBrands = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT brand_id, brandname, alias, logo, description, isactive, isfeatured, createdat, brandproductimage, banner FROM tbl_brand ORDER BY brandname, brand_id'
		);
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh sách thương hiệu' });
	}
};

const getBrandById = async (req, res) => {
	try {
		const result = await pool.query(
			'SELECT brand_id, brandname, alias, logo, description, isactive, isfeatured, createdat, brandproductimage, banner FROM tbl_brand WHERE brand_id = $1',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy thương hiệu' });
		res.json(result.rows[0]);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy thương hiệu' });
	}
};

const createBrand = async (req, res) => {
	const data = parseBrandData(req.body);
	const uploadedFiles = getUploadedBrandFiles(req);
	const logoFile = req.files?.logo?.[0];
	const brandProductImageFile = req.files?.brandproductimage?.[0];
	const bannerFile = req.files?.banner?.[0];
	if (!data.name) {
		removeUploadedFiles(uploadedFiles);
		return res.status(400).json({ message: 'Tên thương hiệu không được để trống' });
	}

	try {
		const result = await pool.query(
			'INSERT INTO tbl_brand (brandname, alias, logo, description, isactive, isfeatured, brandproductimage, banner) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING brand_id, brandname, alias, logo, description, isactive, isfeatured, createdat, brandproductimage, banner',
			[data.name, slugify(data.name), logoFile ? `/media/brands/${logoFile.filename}` : null, data.description, data.isActive, data.isFeatured, brandProductImageFile ? `/media/brands/${brandProductImageFile.filename}` : null, bannerFile ? `/media/brands/${bannerFile.filename}` : null]
		);
		res.status(201).json(result.rows[0]);
	} catch (err) {
		removeUploadedFiles(uploadedFiles);
		console.error(err.message);
		if (err.code === '23505') return res.status(409).json({ message: 'Tên thương hiệu đã tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi thêm thương hiệu' });
	}
};

const updateBrand = async (req, res) => {
	const data = parseBrandData(req.body);
	const uploadedFiles = getUploadedBrandFiles(req);
	const logoFile = req.files?.logo?.[0];
	const brandProductImageFile = req.files?.brandproductimage?.[0];
	const bannerFile = req.files?.banner?.[0];
	if (!data.name) {
		removeUploadedFiles(uploadedFiles);
		return res.status(400).json({ message: 'Tên thương hiệu không được để trống' });
	}

	try {
		const current = await pool.query('SELECT logo, brandproductimage, banner FROM tbl_brand WHERE brand_id = $1', [req.params.id]);
		if (current.rows.length === 0) {
			removeUploadedFiles(uploadedFiles);
			return res.status(404).json({ message: 'Không tìm thấy thương hiệu' });
		}

		const previousLogo = current.rows[0].logo;
		const previousBrandProductImage = current.rows[0].brandproductimage;
		const previousBanner = current.rows[0].banner;
		const logo = logoFile
			? `/media/brands/${logoFile.filename}`
			: data.removeLogo ? null : previousLogo;
		const brandProductImage = brandProductImageFile
			? `/media/brands/${brandProductImageFile.filename}`
			: data.removeBrandProductImage ? null : previousBrandProductImage;
		const banner = bannerFile
			? `/media/brands/${bannerFile.filename}`
			: data.removeBanner ? null : previousBanner;
		const result = await pool.query(
			'UPDATE tbl_brand SET brandname = $1, alias = $2, logo = $3, description = $4, isactive = $5, isfeatured = $6, brandproductimage = $7, banner = $8 WHERE brand_id = $9 RETURNING brand_id, brandname, alias, logo, description, isactive, isfeatured, createdat, brandproductimage, banner',
			[data.name, slugify(data.name), logo, data.description, data.isActive, data.isFeatured, brandProductImage, banner, req.params.id]
		);

		removeBrandImages(
			[previousLogo, previousBrandProductImage, previousBanner].filter(
				(image) => image && image !== logo && image !== brandProductImage && image !== banner,
			),
		);
		res.json(result.rows[0]);
	} catch (err) {
		removeUploadedFiles(uploadedFiles);
		console.error(err.message);
		if (err.code === '23505') return res.status(409).json({ message: 'Tên thương hiệu đã tồn tại' });
		res.status(500).json({ message: 'Lỗi Server khi cập nhật thương hiệu' });
	}
};

const deleteBrand = async (req, res) => {
	try {
		const products = await pool.query('SELECT 1 FROM tbl_product WHERE brand_id = $1 LIMIT 1', [req.params.id]);
		if (products.rows.length > 0) {
			return res.status(409).json({ message: 'Không thể xóa thương hiệu đang được sử dụng bởi sản phẩm' });
		}
		const result = await pool.query(
			'DELETE FROM tbl_brand WHERE brand_id = $1 RETURNING brand_id, logo, brandproductimage, banner',
			[req.params.id]
		);
		if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy thương hiệu' });
		removeBrandImages([result.rows[0].logo, result.rows[0].brandproductimage, result.rows[0].banner]);
		res.json({ message: 'Xóa thương hiệu thành công' });
	} catch (err) {
		console.error(err.message);
		if (err.code === '23503') return res.status(409).json({ message: 'Không thể xóa thương hiệu đang được sử dụng bởi sản phẩm' });
		res.status(500).json({ message: 'Lỗi Server khi xóa thương hiệu' });
	}
};

module.exports = { getBrands, getBrandById, createBrand, updateBrand, deleteBrand };
