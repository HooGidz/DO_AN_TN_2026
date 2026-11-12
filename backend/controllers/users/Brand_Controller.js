const pool = require('../../db');

const getGroupedBrands = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT brand_id, brandname, alias, logo, banner, brandproductimage, description 
       FROM tbl_brand 
       WHERE isactive = true 
       ORDER BY brandname ASC`
    );

    const brands = result.rows.map(row => ({
      brand_id: row.brand_id,
      brandname: row.brandname,
      slug: row.alias || row.brandname.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
      logo_url: row.logo || '',
      banner_url: row.banner || row.brandproductimage || '',
      description: row.description || ''
    }));

    const grouped = {};
    const keys = ['0-9', ...Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i))];
    
    keys.forEach(k => {
      grouped[k] = [];
    });

    brands.forEach(brand => {
      const trimmedName = (brand.brandname || '').trim();
      const firstChar = trimmedName.charAt(0).toUpperCase();
      const cleanChar = firstChar.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

      if (/^[0-9]$/.test(cleanChar)) {
        grouped['0-9'].push(brand);
      } else if (/^[A-Z]$/.test(cleanChar)) {
        if (grouped[cleanChar]) {
          grouped[cleanChar].push(brand);
        }
      } else {
        // Fallback or symbol group
        grouped['0-9'].push(brand);
      }
    });

    res.json({
      success: true,
      total: brands.length,
      data: grouped
    });
  } catch (err) {
    console.error("Error getting grouped brands:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getGroupedBrands };
