const pool = require('../../db');

const ensureWishlistTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tbl_wishlists (
      wishlist_id SERIAL PRIMARY KEY,
      account_id INT REFERENCES tbl_account(account_id) ON DELETE CASCADE,
      product_id INT REFERENCES tbl_product(product_id) ON DELETE CASCADE,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT unique_account_product UNIQUE (account_id, product_id)
    );
  `);
};

const getWishlist = async (req, res) => {
  try {
    await ensureWishlistTable();
    const accountId = req.user.account_id;
    const result = await pool.query(
      `SELECT w.wishlist_id, w.updated_at,
              p.product_id, p.name, p.alias, p.imagemain AS image,
              p.price AS original_price, p.pricesale AS price_sale,
              p.quantity AS stock_quantity,
              b.brandname AS brand
       FROM tbl_wishlists w
       JOIN tbl_product p ON p.product_id = w.product_id
       LEFT JOIN tbl_brand b ON b.brand_id = p.brand_id
       WHERE w.account_id = $1
       ORDER BY w.updated_at DESC`,
      [accountId]
    );

    const items = result.rows.map(row => {
      let formattedDate = "";
      if (row.updated_at) {
        const d = new Date(row.updated_at);
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        formattedDate = `${day}/${month}/${year}`;
      } else {
        formattedDate = "11/11/2026";
      }

      return {
        wishlist_id: row.wishlist_id,
        product_id: row.product_id,
        name: row.name,
        alias: row.alias,
        image: row.image,
        price: Number(row.price_sale ?? row.original_price ?? 0),
        original_price: Number(row.original_price ?? 0),
        stock_quantity: Number(row.stock_quantity ?? 0),
        brand: row.brand || "Hogi",
        updated_at: formattedDate,
      };
    });

    res.json({ success: true, wishlist: items, total_items: items.length });
  } catch (err) {
    console.error("Get wishlist error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

const addToWishlist = async (req, res) => {
  try {
    await ensureWishlistTable();
    const accountId = req.user.account_id;
    const { product_id } = req.body;
    if (!product_id) {
      return res.status(400).json({ success: false, message: "Thiếu product_id" });
    }

    await pool.query(
      `INSERT INTO tbl_wishlists (account_id, product_id, updated_at)
       VALUES ($1, $2, CURRENT_TIMESTAMP)
       ON CONFLICT (account_id, product_id) DO NOTHING`,
      [accountId, product_id]
    );

    res.json({ success: true, message: "Đã thêm vào danh sách yêu thích" });
  } catch (err) {
    console.error("Add wishlist error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

const removeFromWishlist = async (req, res) => {
  try {
    await ensureWishlistTable();
    const accountId = req.user.account_id;
    const id = req.params.id; // wishlist_id

    await pool.query(
      `DELETE FROM tbl_wishlists WHERE wishlist_id = $1 AND account_id = $2`,
      [id, accountId]
    );

    res.json({ success: true, message: "Đã xóa khỏi danh sách yêu thích" });
  } catch (err) {
    console.error("Remove wishlist error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  getWishlist,
  addToWishlist,
  removeFromWishlist,
};
