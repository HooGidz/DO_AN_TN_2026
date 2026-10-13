const pool = require('../../db');

const getHomeData = async (req, res) => {
	try {
		const [
			categories,
			allCategories,
			banners,
			hotProducts,
			products,
			latestProducts,
			topRatedProducts,
			reviewProducts,
			featuredBrands,
			imageBrands,
			blogs,
		] = await Promise.all([
			pool.query(
				'SELECT category_id AS "Category_ID", categoryname AS "CategoryName" FROM tbl_productcategory WHERE isactive = TRUE AND parent_id IS NULL ORDER BY category_id'
			),
			pool.query(
				'SELECT category_id AS "Category_ID", categoryname AS "CategoryName", parent_id AS "Parent_ID" FROM tbl_productcategory WHERE isactive = TRUE ORDER BY category_id'
			),
			pool.query(
				'SELECT banner_id AS "Banner_ID", title AS "Name", image AS "Image" FROM tbl_banner WHERE isactive = TRUE ORDER BY position, banner_id'
			),
			pool.query(
				'SELECT product.product_id AS "Product_ID", product.name AS "Name", product.imagemain AS "ImageMain", product.price AS "Price", product.pricesale AS "PriceSale", brand.brandname AS "Brands" FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id WHERE product.isactive = TRUE AND product.isbestseller = TRUE ORDER BY product.product_id DESC LIMIT 8'
			),
			pool.query(
				'SELECT product.product_id AS "Product_ID", product.name AS "Name", product.imagemain AS "ImageMain", product.price AS "Price", product.pricesale AS "PriceSale", brand.brandname AS "Brands" FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id WHERE product.isactive = TRUE ORDER BY product.product_id DESC LIMIT 12'
			),
			pool.query(
				'SELECT product.product_id AS "Product_ID", product.name AS "Name", product.imagemain AS "ImageMain", product.price AS "Price", product.pricesale AS "PriceSale", brand.brandname AS "Brands" FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id WHERE product.isactive = TRUE AND product.isnew = TRUE ORDER BY product.product_id DESC LIMIT 9'
			),
			pool.query(
				'SELECT product.product_id AS "Product_ID", product.name AS "Name", product.imagemain AS "ImageMain", product.price AS "Price", product.pricesale AS "PriceSale", brand.brandname AS "Brands" FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id WHERE product.isactive = TRUE ORDER BY product.star DESC NULLS LAST, product.product_id DESC LIMIT 9'
			),
			pool.query(
				'SELECT product.product_id AS "Product_ID", product.name AS "Name", product.imagemain AS "ImageMain", product.price AS "Price", product.pricesale AS "PriceSale", brand.brandname AS "Brands" FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id INNER JOIN tbl_productreview review ON review.product_id = product.product_id AND review.isactive = TRUE WHERE product.isactive = TRUE GROUP BY product.product_id, brand.brandname ORDER BY AVG(review.star) DESC NULLS LAST, product.product_id DESC LIMIT 9'
			),
			// 1. Thương hiệu nổi bật
			pool.query(
				'SELECT brand_id AS "Brand_ID", brandname AS "BrandName", logo AS "Logo", brandprodcutimage AS "BrandProductImage", banner AS "Banner", isfeatured AS "IsFeatured" FROM tbl_brand WHERE isactive = TRUE AND isfeatured = TRUE ORDER BY brandname, brand_id'
			),
			// 2. Thương hiệu có ảnh sản phẩm để hiển thị thành thẻ bên phải.
			pool.query(
				'SELECT brand_id AS "Brand_ID", brandname AS "BrandName", logo AS "Logo", brandprodcutimage AS "BrandProductImage", banner AS "Banner", isfeatured AS "IsFeatured" FROM tbl_brand WHERE isactive = TRUE AND brandprodcutimage IS NOT NULL AND TRIM(brandprodcutimage) != \'\' ORDER BY brandname, brand_id'
			),
			pool.query(
				'SELECT blog_id AS "Blog_ID", title AS "Title", image AS "Image", createddate AS "CreatedDate" FROM tbl_blog WHERE isactive = TRUE ORDER BY createddate DESC NULLS LAST, blog_id DESC LIMIT 3'
			),
		]);

		res.json({
			categories: categories.rows,
			allCategories: allCategories.rows,
			banners: banners.rows,
			hotProducts: hotProducts.rows,
			products: products.rows,
			latestProducts: latestProducts.rows,
			topRatedProducts: topRatedProducts.rows,
			reviewProducts: reviewProducts.rows,
			featuredBrands: featuredBrands.rows,
			imageBrands: imageBrands.rows,
		});
	} catch (err) {
		console.error('Lỗi khi tải dữ liệu trang chủ:', err.message);
		res.status(500).json({ message: 'Lỗi Server khi tải dữ liệu trang chủ' });
	}
};

const getHomeCategories = async (req, res) => {
	try {
		const categories = await pool.query(
			'SELECT category_id AS "Category_ID", categoryname AS "CategoryName", parent_id AS "Parent_ID" FROM tbl_productcategory WHERE isactive = TRUE ORDER BY category_id'
		);
		res.json(categories.rows);
	} catch (err) {
		console.error('Lỗi khi tải danh mục trang chủ:', err.message);
		res.status(500).json({ message: 'Lỗi Server khi tải danh mục' });
	}
};

module.exports = { getHomeCategories, getHomeData };