const pool = require("../../db");

const getPriceServiceData = async (req, res) => {
  try {
    const categoriesResult = await pool.query(
      `SELECT category_id, categoryname, alias, position FROM tbl_cliniccategory WHERE isactive = TRUE ORDER BY position ASC, category_id ASC`
    );

    const servicesResult = await pool.query(
      `SELECT 
        service_id AS id,
        category_id AS category_id,
        servicename AS name,
        price AS price,
        pricesale AS pricesale,
        sessions AS sessions,
        duration AS duration,
        imagemain AS image,
        badgetext AS badge,
        bookingcount AS booking,
        star AS star
      FROM tbl_clinicservice 
      WHERE isactive = TRUE 
      ORDER BY service_id ASC`
    );

    res.json({
      success: true,
      data: {
        categories: categoriesResult.rows,
        services: servicesResult.rows
      }
    });
  } catch (err) {
    console.error("Lỗi khi lấy dữ liệu bảng giá dịch vụ:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getPriceServiceData };

