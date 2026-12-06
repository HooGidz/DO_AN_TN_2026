const pool = require("../../db");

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
      clinicServices,
    ] = await Promise.all([
      pool.query(
        'SELECT category_id AS "Category_ID", categoryname AS "CategoryName", alias AS "Alias" FROM tbl_productcategory WHERE isactive = TRUE AND parent_id IS NULL ORDER BY category_id',
      ),
      pool.query(
        'SELECT category_id AS "Category_ID", categoryname AS "CategoryName", parent_id, alias AS "Alias" FROM tbl_productcategory WHERE isactive = TRUE ORDER BY category_id',
      ),
      pool.query(
        'SELECT banner_id AS "Banner_ID", title AS "Name", image AS "Image" FROM tbl_banner WHERE isactive = TRUE ORDER BY position, banner_id',
      ),
      pool.query(
        'SELECT product.product_id AS "Product_ID", product.alias AS "Alias", product.name AS "Name", product.imagemain AS "ImageMain", product.price AS "Price", product.pricesale AS "PriceSale", brand.brandname AS "Brands" FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id WHERE product.isactive = TRUE AND product.isbestseller = TRUE ORDER BY product.product_id DESC LIMIT 9',
      ),
      pool.query(
        'SELECT product.product_id AS "Product_ID", product.alias AS "Alias", product.name AS "Name", product.imagemain AS "ImageMain", product.price AS "Price", product.pricesale AS "PriceSale", brand.brandname AS "Brands" FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id WHERE product.isactive = TRUE ORDER BY product.product_id DESC LIMIT 12',
      ),
      pool.query(
        'SELECT product.product_id AS "Product_ID", product.alias AS "Alias", product.name AS "Name", product.imagemain AS "ImageMain", product.price AS "Price", product.pricesale AS "PriceSale", brand.brandname AS "Brands" FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id WHERE product.isactive = TRUE AND product.isnew = TRUE ORDER BY product.product_id DESC LIMIT 9',
      ),
      pool.query(
        'SELECT product.product_id AS "Product_ID", product.alias AS "Alias", product.name AS "Name", product.imagemain AS "ImageMain", product.price AS "Price", product.pricesale AS "PriceSale", brand.brandname AS "Brands" FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id WHERE product.isactive = TRUE ORDER BY product.star DESC NULLS LAST, product.product_id DESC LIMIT 9',
      ),
      pool.query(
        'SELECT product.product_id AS "Product_ID", product.alias AS "Alias", product.name AS "Name", product.imagemain AS "ImageMain", product.price AS "Price", product.pricesale AS "PriceSale", brand.brandname AS "Brands" FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id INNER JOIN tbl_productreview review ON review.product_id = product.product_id AND review.isactive = TRUE WHERE product.isactive = TRUE GROUP BY product.product_id, brand.brandname ORDER BY AVG(review.star) DESC NULLS LAST, product.product_id DESC LIMIT 9',
      ),
      // 1. Thương hiệu nổi bật
      pool.query(
        'SELECT brand_id AS "Brand_ID", brandname AS "BrandName", logo AS "Logo", brandproductimage AS "BrandProductImage", banner AS "Banner", isfeatured AS "IsFeatured" FROM tbl_brand WHERE isactive = TRUE AND isfeatured = TRUE ORDER BY brandname, brand_id',
      ),
      // 2. Thương hiệu có ảnh sản phẩm để hiển thị thành thẻ bên phải.
      pool.query(
        'SELECT brand_id AS "Brand_ID", brandname AS "BrandName", logo AS "Logo", brandproductimage AS "BrandProductImage", banner AS "Banner", isfeatured AS "IsFeatured" FROM tbl_brand WHERE isactive = TRUE AND brandproductimage IS NOT NULL AND TRIM(brandproductimage) != \'\' ORDER BY brandname, brand_id',
      ),
      pool.query(
        'SELECT service.service_id AS "Service_ID", service.category_id AS "Category_ID", service.servicename AS "ServiceName", service.subtitle AS "Subtitle", service.price AS "Price", service.pricesale AS "PriceSale", service.imagemain AS "ImageMain", service.badgetext AS "BadgeText", service.description AS "Description", service.sessions AS "Sessions", service.duration AS "Duration", category.categoryname AS "CategoryName" FROM tbl_clinicservice service LEFT JOIN tbl_cliniccategory category ON category.category_id = service.category_id WHERE service.isactive = TRUE ORDER BY category.categoryname ASC, service.service_id ASC',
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
      clinicServices: clinicServices.rows,
    });
  } catch (err) {
    console.error("Lỗi khi tải dữ liệu trang chủ:", err.message);
    res.status(500).json({ message: "Lỗi Server khi tải dữ liệu trang chủ" });
  }
};

const getHomeCategories = async (req, res) => {
  try {
    const { brand, q } = req.query;
    let query = `
      SELECT 
        c.category_id AS "Category_ID", 
        c.categoryname AS "CategoryName", 
        c.parent_id AS "Parent_ID",
        c.alias AS "Alias",
        COUNT(DISTINCT p.product_id) AS "ProductCount"
      FROM tbl_productcategory c
      LEFT JOIN tbl_product_category_mapping m ON c.category_id = m.category_id
      LEFT JOIN tbl_product p ON m.product_id = p.product_id AND p.isactive = TRUE
      WHERE c.isactive = TRUE
    `;
    const params = [];

    if (brand) {
      params.push(brand);
      query += ` AND p.brand_id = (SELECT brand_id FROM tbl_brand WHERE alias = $${params.length} OR brandname = $${params.length} OR brand_id::text = $${params.length} LIMIT 1)`;
    }

    if (q) {
      params.push(`%${q}%`);
      query += ` AND p.name ILIKE $${params.length}`;
    }

    query += `
      GROUP BY c.category_id, c.categoryname, c.parent_id
      HAVING COUNT(DISTINCT p.product_id) > 0
      ORDER BY c.category_id
    `;
    const categories = await pool.query(query, params);
    res.json(categories.rows);
  } catch (err) {
    console.error("Lỗi khi tải danh mục trang chủ:", err.message);
    res.status(500).json({ message: "Lỗi Server khi tải danh mục" });
  }
};

module.exports = { getHomeCategories, getHomeData };
