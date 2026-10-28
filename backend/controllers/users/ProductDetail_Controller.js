const pool = require('../../db');

const getProductDetail = async (req, res) => {
  const identifier = req.params.alias || req.params.id || req.params.slug;
  try {
    const productResult = await pool.query(
      `SELECT product.*, brand.brandname, brand.logo AS brandlogo,
        COALESCE((SELECT ARRAY_AGG(DISTINCT mapping.category_id)
          FROM tbl_product_category_mapping mapping
          WHERE mapping.product_id = product.product_id), ARRAY[]::integer[]) AS category_ids
       FROM tbl_product product
       LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id
       WHERE product.product_id::text = $1 OR product.alias = $1
       LIMIT 1`,
      [identifier],
    );
    if (productResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Không tìm thấy sản phẩm" });
    }

    const product = productResult.rows[0];
    const [reviewsResult, relatedResult, clinicServicesResult, categoriesResult, questionsResult, imagesResult] = await Promise.all([
      pool.query(
        `SELECT review.*, account.fullname AS account_fullname, account.username AS account_username
         FROM tbl_productreview review
         LEFT JOIN tbl_account account ON account.account_id = review.account_id
         WHERE review.product_id = $1 AND review.isactive = TRUE
         ORDER BY review.createddate DESC NULLS LAST, review.productreview_id DESC`,
        [product.product_id],
      ),
      pool.query(
        `SELECT DISTINCT product.product_id, product.name, product.alias, product.imagemain,
          product.price, product.pricesale, product.star, brand.brandname
         FROM tbl_product product
         LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id
         LEFT JOIN tbl_product_category_mapping mapping ON mapping.product_id = product.product_id
         WHERE product.isactive = TRUE AND product.product_id <> $1
           AND (product.brand_id = $2 OR mapping.category_id = ANY($3::integer[]))
         ORDER BY product.product_id DESC LIMIT 8`,
        [product.product_id, product.brand_id, product.category_ids],
      ),
      pool.query(
        `SELECT service_id, category_id, servicename, subtitle, price, pricesale, imagemain, badgetext, sessions, duration,bookingcount, star, alias
         FROM tbl_clinicservice
         WHERE isactive = TRUE
         ORDER BY service_id DESC LIMIT 5`
      ),
      pool.query(
        `WITH RECURSIVE category_paths AS (
          SELECT category_id, categoryname, alias, parent_id, category_id AS leaf_id, 0 AS depth
          FROM tbl_productcategory
          WHERE isactive = TRUE AND category_id = ANY($1::integer[])
          UNION ALL
          SELECT parent.category_id, parent.categoryname, parent.alias, parent.parent_id,
            paths.leaf_id, paths.depth + 1
          FROM tbl_productcategory parent
          JOIN category_paths paths ON parent.category_id = paths.parent_id
          WHERE parent.isactive = TRUE
        )
        SELECT leaf_id,
          JSON_AGG(
            JSON_BUILD_OBJECT(
              'category_id', category_id,
              'categoryname', categoryname,
              'alias', alias,
              'parent_id', parent_id
            ) ORDER BY depth DESC
          ) AS path
        FROM category_paths
        GROUP BY leaf_id
        ORDER BY leaf_id`,
        [product.category_ids],
      ),
      pool.query(
        `SELECT qa.*, account.fullname AS account_fullname, account.username AS account_username
         FROM tbl_productqa qa
         LEFT JOIN tbl_account account ON account.account_id = qa.account_id
         WHERE qa.product_id = $1 AND qa.isactive = TRUE
         ORDER BY qa.createdat DESC NULLS LAST, qa.qa_id DESC`,
        [product.product_id],
      ),
      pool.query(
        `SELECT imageurl FROM tbl_productimage WHERE product_id = $1 AND isactive = TRUE`,
        [product.product_id]
      )
    ]);
    const galleryImages = [
      product.imagemain,
      ...imagesResult.rows.map(row => row.imageurl),
      ...(product.detail || "").match(/\/media\/products\/[a-zA-Z0-9._-]+/g) || [],
    ].filter(Boolean).filter((image, index, images) => images.indexOf(image) === index);
    const reviews = reviewsResult.rows;
    const questions = questionsResult.rows;
    const price = Number(product.pricesale ?? product.price ?? 0);
    const originalPrice = Number(product.price ?? 0);

    res.json({
      success: true,
      data: {
        product: {
          ...product,
          galleryImages,
          gallery: galleryImages,
          options: product.size ? String(product.size).split(",").map((value) => value.trim()).filter(Boolean) : [],
          specs: {
            sku: product.sku, barcode: product.barcode, origin: product.origin,
            skintype: product.skintype, unit: product.unit, expirydate: product.expirydate,
          },
          discountPercent: originalPrice > 0 ? Math.round((1 - price / originalPrice) * 100) : 0,
          reviews, questions, reviewCount: reviews.length, questionCount: questions.length,
          categoryPaths: categoriesResult.rows.map((row) => row.path),
        },
        relatedProducts: relatedResult.rows,
        clinicServices: clinicServicesResult.rows,
      },
    });
  } catch (err) {
    console.error("Lỗi khi lấy chi tiết sản phẩm:", err.message);
    res.status(500).json({ success: false, message: "Lỗi Server khi lấy chi tiết sản phẩm" });
  }
};

module.exports = { getProductDetail };
