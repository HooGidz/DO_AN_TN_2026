const pool = require("../../db");
const splitFilter = (value) => String(value || "").split(",").map((item) => item.trim()).filter(Boolean);

const getSearchSuggestions = async (req, res) => {
  try {
    const q = (req.query.q || req.query.search || "").trim();
    if (!q) {
      return res.json([]);
    }
    const queryText = `%${q}%`;
    const result = await pool.query(
      `SELECT 
        p.product_id, 
        p.name, 
        p.alias, 
        p.imagemain AS image, 
        p.price, 
        p.pricesale AS price_sale,
        b.brandname AS brand
      FROM tbl_product p
      LEFT JOIN tbl_brand b ON b.brand_id = p.brand_id
      WHERE p.isactive = TRUE 
        AND (p.name ILIKE $1 OR b.brandname ILIKE $1)
      LIMIT 6;`,
      [queryText]
    );
    res.json(result.rows);
  } catch (error) {
    console.error("Error in getSearchSuggestions:", error);
    res.status(500).json({ message: "Lỗi server khi lấy gợi ý tìm kiếm" });
  }
};

const getProducts = async (req, res) => {
  try {
    const {
      category,
      brand,
      skintype,
      size,
      origin,
      minPrice,
      maxPrice,
      sort,
      bestseller,
      search,
      q,
      page = 1,
      limit = 40,
    } = req.query;
    const conditions = ["product.isactive = TRUE"];
    const values = [];
    let paramIndex = 1;

    if (category) {
      values.push(category);
      conditions.push(
        `EXISTS (
          WITH RECURSIVE category_tree AS (
            SELECT category_id
            FROM tbl_productcategory
            WHERE isactive = TRUE AND (alias = $${paramIndex} OR categoryname ILIKE $${paramIndex} OR category_id::text = $${paramIndex})
            UNION
            SELECT child.category_id
            FROM tbl_productcategory child
            JOIN category_tree parent ON child.parent_id = parent.category_id
            WHERE child.isactive = TRUE
          )
          SELECT 1
          FROM tbl_product_category_mapping m
          WHERE m.product_id = product.product_id
            AND m.category_id IN (SELECT category_id FROM category_tree)
        )`,
      );
      paramIndex++;
    }
    if (brand) {
      values.push(brand);
      conditions.push(
        `(brand.alias = $${paramIndex} OR brand.brandname ILIKE $${paramIndex})`,
      );
      paramIndex++;
    }
    if (skintype) {
      values.push(splitFilter(skintype));
      conditions.push(`product.skintype = ANY($${paramIndex}::text[])`);
      paramIndex++;
    }
    if (size) {
      values.push(splitFilter(size));
      conditions.push(`product.size = ANY($${paramIndex}::text[])`);
      paramIndex++;
    }
    if (origin) {
      values.push(splitFilter(origin));
      conditions.push(`product.origin = ANY($${paramIndex}::text[])`);
      paramIndex++;
    }
    if (minPrice) {
      values.push(minPrice);
      conditions.push(
        `COALESCE(product.pricesale, product.price) >= $${paramIndex++}`,
      );
    }
    if (maxPrice) {
      values.push(maxPrice);
      conditions.push(
        `COALESCE(product.pricesale, product.price) <= $${paramIndex++}`,
      );
    }
    if (["true", "1"].includes(String(bestseller || "").toLowerCase())) {
      conditions.push("product.isbestseller = TRUE");
    }
    const searchVal = q !== undefined && q !== null ? q : search;
    values.push(searchVal || null);
    conditions.push(
      `($${paramIndex}::text IS NULL OR product.name ILIKE '%' || $${paramIndex} || '%' OR brand.brandname ILIKE '%' || $${paramIndex} || '%')`
    );
    paramIndex++;

    const whereClause = conditions.join(" AND ");
    const count = (
      await pool.query(
        `SELECT COUNT(*) FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id WHERE ${whereClause}`,
        values,
      )
    ).rows[0].count;

    let categoryInfo = null;
    let breadcrumbs = [];
    if (category) {
      const catPathRes = await pool.query(
        `WITH RECURSIVE category_path AS (
          SELECT category_id, categoryname, alias, parent_id, 1 as depth
          FROM tbl_productcategory
          WHERE isactive = TRUE AND (alias = $1 OR categoryname ILIKE $1 OR category_id::text = $1)
          UNION ALL
          SELECT parent.category_id, parent.categoryname, parent.alias, parent.parent_id, cp.depth + 1
          FROM tbl_productcategory parent
          JOIN category_path cp ON parent.category_id = cp.parent_id
          WHERE parent.isactive = TRUE
        )
        SELECT category_id, categoryname, alias, parent_id, depth
        FROM category_path
        ORDER BY depth DESC`,
        [category],
      );
      if (catPathRes.rows.length > 0) {
        breadcrumbs = catPathRes.rows;
        categoryInfo = catPathRes.rows[catPathRes.rows.length - 1];
      }
    }

    let sidebarCategories = [];
    if (category) {
      const currentCatRes = await pool.query(
        `SELECT category_id, parent_id FROM tbl_productcategory WHERE isactive = TRUE AND (alias = $1 OR categoryname ILIKE $1 OR category_id::text = $1) LIMIT 1`,
        [category]
      );
      if (currentCatRes.rows.length > 0) {
        const curCat = currentCatRes.rows[0];
        
        // Find top-level root category
        const rootCatRes = await pool.query(
          `WITH RECURSIVE up_tree AS (
            SELECT category_id, categoryname, alias, parent_id, 1 as depth
            FROM tbl_productcategory
            WHERE isactive = TRUE AND category_id = $1
            UNION ALL
            SELECT p.category_id, p.categoryname, p.alias, p.parent_id, ut.depth + 1
            FROM tbl_productcategory p
            JOIN up_tree ut ON p.category_id = ut.parent_id
            WHERE p.isactive = TRUE
          )
          SELECT category_id FROM up_tree WHERE parent_id IS NULL LIMIT 1`,
          [curCat.category_id]
        );

        const rootId = rootCatRes.rows.length > 0 ? rootCatRes.rows[0].category_id : curCat.category_id;

        // Show the root, its direct children, and only the current category's children.
        const treeRes = await pool.query(
          `WITH visible_categories AS (
            SELECT category_id, categoryname, alias, parent_id, 0 AS level, 0 AS sort_order
            FROM tbl_productcategory
            WHERE isactive = TRUE AND category_id = $1
            UNION ALL
            SELECT category_id, categoryname, alias, parent_id, 1 AS level, 1 AS sort_order
            FROM tbl_productcategory
            WHERE isactive = TRUE AND parent_id = $1
            UNION ALL
            SELECT category_id, categoryname, alias, parent_id,
              CASE WHEN $1 = $2 THEN 1 ELSE 2 END AS level,
              2 AS sort_order
            FROM tbl_productcategory
            WHERE isactive = TRUE AND parent_id = $2
          ),
          deduplicated AS (
            SELECT DISTINCT ON (category_id)
              category_id, categoryname, alias, parent_id, level, sort_order
            FROM visible_categories
            ORDER BY category_id, level
          )
          SELECT category_id, categoryname, alias, parent_id, level
          FROM deduplicated
          ORDER BY
            CASE
              WHEN category_id = $1 THEN 0
              WHEN category_id = $2 THEN 1
              WHEN parent_id = $2 THEN 2
              WHEN parent_id = $1 THEN 3
              ELSE 4
            END,
            categoryname`,
          [rootId, curCat.category_id]
        );
        sidebarCategories = treeRes.rows;
      }
    } else {
      const rootCatRes = await pool.query(
        `SELECT category_id, categoryname, alias, parent_id, 0 AS level FROM tbl_productcategory WHERE isactive = TRUE AND parent_id IS NULL ORDER BY categoryname`
      );
      sidebarCategories = rootCatRes.rows;
    }

    const allCategoriesRes = await pool.query(
      `SELECT category_id, categoryname, alias, parent_id FROM tbl_productcategory WHERE isactive = TRUE ORDER BY categoryname`
    );

    let orderBy = "ORDER BY product.product_id DESC";
    if (sort === "Giá thấp đến cao") {
      orderBy = "ORDER BY COALESCE(product.pricesale, product.price) ASC";
    } else if (sort === "Giá cao đến thấp") {
      orderBy = "ORDER BY COALESCE(product.pricesale, product.price) DESC";
    } else if (sort === "Bán chạy") {
      orderBy =
        "ORDER BY CASE WHEN LOWER(COALESCE(product.isbestseller::text, '')) IN ('true', '1') THEN 0 ELSE 1 END, product.product_id DESC";
    } else if (sort === "Sản phẩm mới" || sort === "Mới nhất") {
      orderBy = "ORDER BY product.product_id DESC";
    }

    const sql = `SELECT product.*, brand.brandname AS "Brands" FROM tbl_product product LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id WHERE ${whereClause} ${orderBy} LIMIT ${parseInt(limit)} OFFSET ${(parseInt(page) - 1) * parseInt(limit)}`;
    const result = await pool.query(sql, values);
    res.json({
      success: true,
      data: result.rows,
      total: parseInt(count, 10) || 0,
      category: categoryInfo,
      breadcrumbs,
      sidebarCategories,
      allCategories: allCategoriesRes.rows,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getProductById = async (req, res) => {
  try {
    const param = req.params.id;
    const isNumeric = /^\d+$/.test(param);

    const sql = isNumeric
      ? `SELECT product.*, brand.brandname AS "Brands" 
         FROM tbl_product product 
         LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id 
         WHERE (product.product_id = $1 OR product.alias = $2) AND product.isactive = TRUE LIMIT 1`
      : `SELECT product.*, brand.brandname AS "Brands" 
         FROM tbl_product product 
         LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id 
         WHERE product.alias = $1 AND product.isactive = TRUE LIMIT 1`;

    const values = isNumeric ? [parseInt(param, 10), param] : [param];
    const result = await pool.query(sql, values);
    const product = result.rows[0];

    if (!product) {
      return res.status(404).json({ success: false, message: "Không tìm thấy sản phẩm" });
    }

    // Lấy ảnh phụ
    const subImagesResult = await pool.query(
      'SELECT imageurl FROM tbl_productimage WHERE product_id = $1 AND isactive = TRUE',
      [product.product_id]
    );

    const subImages = subImagesResult.rows.map((row) => row.imageurl);

    // Kết hợp ảnh chính (vị trí đầu) và ảnh phụ
    const galleryImages = [product.imagemain, ...subImages].filter(Boolean);

    res.json({ success: true, data: { ...product, galleryImages } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getProductFilters = async (req, res) => {
  try {
    const [c, b] = await Promise.all([
      pool.query(
        'SELECT category_id AS "Category_ID", categoryname AS "CategoryName", alias FROM tbl_productcategory WHERE isactive = TRUE',
      ),
      pool.query(
        'SELECT brand_id AS "Brand_ID", brandname AS "BrandName", alias FROM tbl_brand WHERE isactive = TRUE',
      ),
    ]);
    res.json({ success: true, data: { categories: c.rows, brands: b.rows } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
// Hàm lấy danh sách thương hiệu thuộc danh mục / điều kiện lọc đang chọn
const getBrands = async (req, res) => {
  try {
    const { category, brand, q } = req.query;
    const values = [];
    let whereClause = "WHERE product.isactive = TRUE AND brand.isactive = TRUE";

    if (category) {
      values.push(category);
      whereClause += ` AND EXISTS (
        WITH RECURSIVE category_tree AS (
          SELECT category_id
          FROM tbl_productcategory
          WHERE isactive = TRUE AND (alias = $${values.length} OR categoryname ILIKE $${values.length})
          UNION
          SELECT child.category_id
          FROM tbl_productcategory child
          JOIN category_tree parent ON child.parent_id = parent.category_id
          WHERE child.isactive = TRUE
        )
        SELECT 1
        FROM tbl_product_category_mapping m
        WHERE m.product_id = product.product_id
          AND m.category_id IN (SELECT category_id FROM category_tree)
      )`;
    }
    if (brand) {
      values.push(brand);
      whereClause += ` AND EXISTS (SELECT 1 FROM tbl_brand b WHERE b.brand_id = product.brand_id AND (b.alias = $${values.length} OR b.brandname ILIKE $${values.length}))`;
    }
    if (q) {
      values.push(`%${q}%`);
      whereClause += ` AND product.name ILIKE $${values.length}`;
    }

    const sql = `
      SELECT 
        brand.brand_id, 
        brand.brandname, 
        brand.alias, 
        brand.logo, 
        brand.description,
        brand.brandproductimage,
        brand.banner,
        COUNT(product.product_id) AS product_count
      FROM tbl_brand brand
      JOIN tbl_product product ON product.brand_id = brand.brand_id
      ${whereClause}
      GROUP BY brand.brand_id, brand.brandname, brand.alias, brand.logo, brand.description,
               brand.brandproductimage, brand.banner
      HAVING COUNT(product.product_id) > 0
      ORDER BY brand.brandname ASC
    `;

    const result = await pool.query(sql, values);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error("Lỗi getBrands theo category/q:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};
const getSkinTypes = async (req, res) => {
  try {
    const { category, brand, q } = req.query;
    const values = [];
    let whereClause = "WHERE product.isactive = TRUE AND product.skintype IS NOT NULL AND product.skintype != ''";

    if (category) {
      values.push(category);
      whereClause += ` AND EXISTS (
        WITH RECURSIVE category_tree AS (
          SELECT category_id
          FROM tbl_productcategory
          WHERE isactive = TRUE AND (alias = $${values.length} OR categoryname ILIKE $${values.length})
          UNION
          SELECT child.category_id
          FROM tbl_productcategory child
          JOIN category_tree parent ON child.parent_id = parent.category_id
          WHERE child.isactive = TRUE
        )
        SELECT 1
        FROM tbl_product_category_mapping m
        WHERE m.product_id = product.product_id
          AND m.category_id IN (SELECT category_id FROM category_tree)
      )`;
    }
    if (brand) {
      values.push(brand);
      whereClause += ` AND EXISTS (SELECT 1 FROM tbl_brand b WHERE b.brand_id = product.brand_id AND (b.alias = $${values.length} OR b.brandname ILIKE $${values.length}))`;
    }
    if (q) {
      values.push(`%${q}%`);
      whereClause += ` AND product.name ILIKE $${values.length}`;
    }

    const sql = `
      SELECT 
        product.skintype AS skintype,
        COUNT(product.product_id) AS product_count
      FROM tbl_product product
      ${whereClause}
      GROUP BY product.skintype
      HAVING COUNT(product.product_id) > 0
      ORDER BY product.skintype ASC
    `;

    const result = await pool.query(sql, values);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error("Lỗi getSkinTypes theo category/q:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};
const getSizes = async (req, res) => {
  try {
    const { category, brand, q } = req.query;
    const values = [];
    let whereClause = "WHERE product.isactive = TRUE AND product.size IS NOT NULL AND product.size != ''";

    if (category) {
      values.push(category);
      whereClause += ` AND EXISTS (
        WITH RECURSIVE category_tree AS (
          SELECT category_id
          FROM tbl_productcategory
          WHERE isactive = TRUE AND (alias = $${values.length} OR categoryname ILIKE $${values.length})
          UNION
          SELECT child.category_id
          FROM tbl_productcategory child
          JOIN category_tree parent ON child.parent_id = parent.category_id
          WHERE child.isactive = TRUE
        )
        SELECT 1
        FROM tbl_product_category_mapping m
        WHERE m.product_id = product.product_id
          AND m.category_id IN (SELECT category_id FROM category_tree)
      )`;
    }
    if (brand) {
      values.push(brand);
      whereClause += ` AND EXISTS (SELECT 1 FROM tbl_brand b WHERE b.brand_id = product.brand_id AND (b.alias = $${values.length} OR b.brandname ILIKE $${values.length}))`;
    }
    if (q) {
      values.push(`%${q}%`);
      whereClause += ` AND product.name ILIKE $${values.length}`;
    }

    const sql = `
      SELECT 
        product.size AS size,
        COUNT(product.product_id) AS product_count
      FROM tbl_product product
      ${whereClause}
      GROUP BY product.size
      HAVING COUNT(product.product_id) > 0
      ORDER BY product.size ASC
    `;

    const result = await pool.query(sql, values);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error("Lỗi getSizes theo category/q:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

const getOrigins = async (req, res) => {
  try {
    const { category, brand, q } = req.query;
    const values = [];
    let whereClause = "WHERE product.isactive = TRUE AND product.origin IS NOT NULL AND product.origin != ''";

    if (category) {
      values.push(category);
      whereClause += ` AND EXISTS (
        WITH RECURSIVE category_tree AS (
          SELECT category_id
          FROM tbl_productcategory
          WHERE isactive = TRUE AND (alias = $${values.length} OR categoryname ILIKE $${values.length})
          UNION
          SELECT child.category_id
          FROM tbl_productcategory child
          JOIN category_tree parent ON child.parent_id = parent.category_id
          WHERE child.isactive = TRUE
        )
        SELECT 1
        FROM tbl_product_category_mapping m
        WHERE m.product_id = product.product_id
          AND m.category_id IN (SELECT category_id FROM category_tree)
      )`;
    }
    if (brand) {
      values.push(brand);
      whereClause += ` AND EXISTS (SELECT 1 FROM tbl_brand b WHERE b.brand_id = product.brand_id AND (b.alias = $${values.length} OR b.brandname ILIKE $${values.length}))`;
    }
    if (q) {
      values.push(`%${q}%`);
      whereClause += ` AND product.name ILIKE $${values.length}`;
    }

    const sql = `
      SELECT 
        product.origin AS origin,
        COUNT(product.product_id) AS product_count
      FROM tbl_product product
      ${whereClause}
      GROUP BY product.origin
      HAVING COUNT(product.product_id) > 0
      ORDER BY product.origin ASC
    `;

    const result = await pool.query(sql, values);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error("Lỗi getOrigins theo category/brand/q:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};


const getBestSellerProducts = async (req, res) => {
  try {
    const { category, q, limit = 6 } = req.query;
    const values = [];
    let whereClause = "WHERE product.isactive = TRUE";

    if (category) {
      values.push(category);
      whereClause += ` AND EXISTS (
        WITH RECURSIVE category_tree AS (
          SELECT category_id
          FROM tbl_productcategory
          WHERE isactive = TRUE AND (alias = $${values.length} OR categoryname ILIKE $${values.length})
          UNION
          SELECT child.category_id
          FROM tbl_productcategory child
          JOIN category_tree parent ON child.parent_id = parent.category_id
          WHERE child.isactive = TRUE
        )
        SELECT 1
        FROM tbl_product_category_mapping m
        WHERE m.product_id = product.product_id
          AND m.category_id IN (SELECT category_id FROM category_tree)
      )`;
    }
    if (q) {
      values.push(`%${q}%`);
      whereClause += ` AND product.name ILIKE $${values.length}`;
    }

    const sql = `
      SELECT product.*, brand.brandname AS "Brands" 
      FROM tbl_product product 
      LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id 
      ${whereClause} 
      ORDER BY 
        CASE 
          WHEN product.isbestseller = TRUE OR product.isbestseller::text = '1' THEN 0 
          ELSE 1 
        END, 
        product.product_id DESC 
      LIMIT ${parseInt(limit)}
    `;

    const result = await pool.query(sql, values);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error("Lỗi getBestSellerProducts:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { 
  getProducts, 
  getProductById, 
  getProductFilters, 
  getBrands, 
  getSkinTypes, 
  getSizes, 
  getOrigins, 
  getBestSellerProducts,
  getSearchSuggestions,
};
