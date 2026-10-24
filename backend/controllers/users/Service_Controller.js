const pool = require("../../db");

const getServices = async (req, res) => {
  try {
    const { sort, category, priceFrom, priceTo, limit = 10, page = 1 } = req.query;

    const parsedLimit = Number(limit) > 0 ? Number(limit) : 10;
    const parsedPage = Number(page) > 0 ? Number(page) : 1;
    const offset = (parsedPage - 1) * parsedLimit;

    let baseWhere = ` FROM tbl_clinicservice service LEFT JOIN tbl_cliniccategory category ON category.category_id = service.category_id WHERE service.isactive = TRUE `;
    const queryParams = [];
    let paramIndex = 1;

    if (category) {
      baseWhere += ` AND (category.alias = $${paramIndex} OR category.categoryname ILIKE $${paramIndex} OR CAST(service.category_id AS TEXT) = $${paramIndex})`;
      queryParams.push(category);
      paramIndex++;
    }

    if (priceFrom !== "" && priceFrom !== null && priceFrom !== undefined && !isNaN(priceFrom)) {
      baseWhere += ` AND COALESCE(service.pricesale, service.price) >= $${paramIndex}`;
      queryParams.push(Number(priceFrom));
      paramIndex++;
    }

    if (priceTo !== "" && priceTo !== null && priceTo !== undefined && !isNaN(priceTo)) {
      baseWhere += ` AND COALESCE(service.pricesale, service.price) <= $${paramIndex}`;
      queryParams.push(Number(priceTo));
      paramIndex++;
    }

    // 1. Get total count
    const countQuery = `SELECT COUNT(*) AS total ${baseWhere}`;
    const countResult = await pool.query(countQuery, queryParams);
    const totalItems = Number(countResult.rows[0]?.total || 0);

    // 2. Main data query
    let query = `
      SELECT 
        service.service_id AS "service_id", 
        service.category_id AS "category_id", 
        service.servicename AS "servicename", 
        service.subtitle AS "subtitle", 
        service.price AS "price", 
        service.pricesale AS "pricesale", 
        service.imagemain AS "imagemain", 
        service.badgetext AS "badgetext", 
        service.description AS "description", 
        service.sessions AS "sessions",
        service.star AS "star", 
        service.duration AS "duration", 
        category.categoryname AS "categoryname",
        category.alias AS "categoryalias"
      ${baseWhere}
    `;

    // Sắp xếp theo tab lọc
    if (sort === "moinhat") {
      query += ` ORDER BY service.service_id DESC`;
    } else if (sort === "banchay") {
      query += ` ORDER BY service.bookingcount DESC NULLS LAST, service.service_id ASC`;
    } else if (sort === "giathap") {
      query += ` ORDER BY COALESCE(service.pricesale, service.price) ASC`;
    } else if (sort === "giacao") {
      query += ` ORDER BY COALESCE(service.pricesale, service.price) DESC`;
    } else {
      query += ` ORDER BY category.categoryname ASC, service.service_id ASC`;
    }

    query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    queryParams.push(parsedLimit, offset);

    const result = await pool.query(query, queryParams);
    res.json({ 
      success: true, 
      data: result.rows, 
      total: totalItems, 
      page: parsedPage, 
      limit: parsedLimit 
    });
  } catch (err) {
    console.error("Lỗi khi lấy dịch vụ:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

const getServiceCategories = async (req, res) => {
  try {
    const query = `
      SELECT 
        c.category_id, 
        c.categoryname, 
        c.alias,
        COUNT(s.service_id) AS count
      FROM tbl_cliniccategory c
      LEFT JOIN tbl_clinicservice s ON c.category_id = s.category_id AND s.isactive = TRUE
      WHERE c.isactive = TRUE
      GROUP BY c.category_id, c.categoryname, c.alias
      ORDER BY c.categoryname ASC
    `;
    const result = await pool.query(query);
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error("Lỗi khi lấy danh mục dịch vụ:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

const getSuggestedServices = async (req, res) => {
  try {
    const query = `
      SELECT 
        service.service_id AS "id", 
        service.servicename AS "title", 
        service.subtitle AS "subtitle", 
        service.price AS "price", 
        service.pricesale AS "pricesale", 
        service.imagemain AS "img", 
        service.badgetext AS "badge", 
        service.sessions AS "sessions",
        service.star AS "rating", 
        service.duration AS "duration", 
        category.categoryname AS "categoryname"
      FROM tbl_clinicservice service 
      LEFT JOIN tbl_cliniccategory category ON category.category_id = service.category_id 
      WHERE service.isactive = TRUE 
      ORDER BY service.service_id DESC 
      LIMIT 12
    `;
    const result = await pool.query(query);
    const formatted = result.rows.map(row => ({
      id: row.id,
      title: row.title,
      img: row.img,
      badge: row.badge || "BÁC SĨ DA LIỄU - Tư vấn chăm sóc da miễn phí",
      price: row.pricesale ? Number(row.pricesale).toLocaleString('vi-VN') + ' đ' : (row.price ? Number(row.price).toLocaleString('vi-VN') + ' đ' : ''),
      rating: row.rating ? Number(row.rating).toFixed(1) : "5.0",
      reviews: "1",
      sales: "88.0k/tháng",
      time: `${row.sessions || '1 Lần'}${row.duration ? ` | ${row.duration}` : ''}`
    }));
    res.json({ success: true, data: formatted });
  } catch (err) {
    console.error("Lỗi khi lấy dịch vụ gợi ý:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getServices, getServiceCategories, getSuggestedServices };



