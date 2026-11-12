const pool = require("../../db");

const getGlobalSearch = async (req, res) => {
  try {
    const q = (req.query.q || req.query.search || "").trim();
    if (!q) {
      return res.json({
        success: true,
        primaryType: "product",
        matchedBrand: null,
        products: [],
        services: [],
        suggestions: []
      });
    }

    const pattern = `%${q}%`;
    const lowerQ = q.toLowerCase();

    // 3 parallel queries as specified
    const [brandResult, productResult, serviceResult] = await Promise.all([
      pool.query(
        `SELECT brand_id, brandname, alias AS slug FROM tbl_brand WHERE brandname ILIKE $1 LIMIT 1`,
        [pattern]
      ),
      pool.query(
        `SELECT product_id, name, alias, price, pricesale AS price_sale, imagemain AS image FROM tbl_product WHERE isactive = TRUE AND name ILIKE $1 LIMIT 5`,
        [pattern]
      ),
      pool.query(
        `SELECT service_id, servicename AS service_name, alias, price, pricesale AS price_sale, imagemain AS image FROM tbl_clinicservice WHERE isactive = TRUE AND servicename ILIKE $1 LIMIT 5`,
        [pattern]
      )
    ]);

    const matchedBrand = brandResult.rows[0] || null;
    const products = productResult.rows;
    const services = serviceResult.rows;

    // Determine primaryType:
    // A. Brand match
    // B. Service keywords or services > products
    // C. Product otherwise
    const serviceKeywords = ["khám", "điều trị", "laser", "pico", "mụn", "sẹo", "trẻ hóa", "tẩy nốt ruồi", "spa", "tắm trắng"];
    const hasServiceKeyword = serviceKeywords.some(kw => lowerQ.includes(kw));

    let primaryType = "product";
    if (matchedBrand && (matchedBrand.brandname.toLowerCase() === lowerQ || matchedBrand.brandname.toLowerCase().includes(lowerQ))) {
      primaryType = "brand";
    } else if (hasServiceKeyword || services.length > products.length) {
      primaryType = "service";
    } else if (matchedBrand) {
      primaryType = "brand";
    }

    // Suggestions list
    const suggestions = [
      q,
      `dịch vụ phòng khám ${q}`,
      `Trẻ Hóa Da`,
      ...products.slice(0, 2).map(p => p.name),
      ...services.slice(0, 2).map(s => s.service_name)
    ].filter((v, i, arr) => arr.indexOf(v) === i).slice(0, 6);

    res.json({
      success: true,
      primaryType,
      matchedBrand,
      products,
      services,
      suggestions
    });
  } catch (err) {
    console.error("Error in getGlobalSearch:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  getGlobalSearch
};
