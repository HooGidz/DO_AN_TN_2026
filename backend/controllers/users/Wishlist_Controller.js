const pool = require("../../db");

const getWishlist = async (req, res) => {
  try {
    const accountId = req.user.account_id;
    const result = await pool.query(
      `SELECT w.wishlist_id, w.updated_at, w.product_id, w.service_id,
              p.name, p.alias, p.imagemain AS image,
              p.price AS original_price, p.pricesale AS price_sale,
              p.quantity AS stock_quantity,
              b.brandname AS brand,
              s.servicename, s.alias AS service_alias, s.imagemain AS service_image,
              s.price AS service_original_price, s.pricesale AS service_price_sale,
              s.isactive AS service_isactive,
              CASE 
                WHEN w.service_id IS NOT NULL THEN 'service'
                ELSE 'product'
              END AS item_type
       FROM tbl_wishlist w
       LEFT JOIN tbl_product p ON p.product_id = w.product_id
       LEFT JOIN tbl_brand b ON b.brand_id = p.brand_id
       LEFT JOIN tbl_clinicservice s ON s.service_id = w.service_id
       WHERE w.account_id = $1
       ORDER BY w.updated_at DESC`,
      [accountId],
    );

    const items = result.rows.map((row) => {
      let formattedDate = "";
      if (row.updated_at) {
        const d = new Date(row.updated_at);
        const day = String(d.getDate()).padStart(2, "0");
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const year = d.getFullYear();
        formattedDate = `${day}/${month}/${year}`;
      } else {
        formattedDate = "11/11/2026";
      }

      const itemType =
        row.item_type || (row.service_id ? "service" : "product");

      if (itemType === "service") {
        return {
          wishlist_id: row.wishlist_id,
          item_type: "service",
          service_id: row.service_id,
          name: row.servicename || "Dịch vụ phòng khám",
          alias: row.service_alias || row.service_id,
          image: row.service_image || "",
          price: Number(
            row.service_price_sale ?? row.service_original_price ?? 0,
          ),
          original_price: Number(row.service_original_price ?? 0),
          stock_quantity: row.service_isactive !== false ? 1 : 0,
          brand: "Hasaki Clinic",
          updated_at: formattedDate,
        };
      } else {
        return {
          wishlist_id: row.wishlist_id,
          item_type: "product",
          product_id: row.product_id,
          name: row.name || "Sản phẩm",
          alias: row.alias || row.product_id,
          image: row.image || "",
          price: Number(row.price_sale ?? row.original_price ?? 0),
          original_price: Number(row.original_price ?? 0),
          stock_quantity: Number(row.stock_quantity ?? 0),
          brand: row.brand || "HOOGI",
          updated_at: formattedDate,
        };
      }
    });

    res.json({ success: true, wishlist: items, total_items: items.length });
  } catch (err) {
    console.error("Get wishlist error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

const addToWishlist = async (req, res) => {
  try {
    const accountId = req.user.account_id;
    const { product_id, service_id } = req.body;
    if (!product_id && !service_id) {
      return res
        .status(400)
        .json({ success: false, message: "Thiếu product_id hoặc service_id" });
    }

    if (service_id) {
      await pool.query(
        `INSERT INTO tbl_wishlist (account_id, service_id, updated_at)
         VALUES ($1, $2, CURRENT_TIMESTAMP)
         ON CONFLICT (account_id, service_id) DO NOTHING`,
        [accountId, service_id],
      );
    } else {
      await pool.query(
        `INSERT INTO tbl_wishlist (account_id, product_id, updated_at)
         VALUES ($1, $2, CURRENT_TIMESTAMP)
         ON CONFLICT (account_id, product_id) DO NOTHING`,
        [accountId, product_id],
      );
    }

    res.json({ success: true, message: "Đã thêm vào danh sách yêu thích" });
  } catch (err) {
    console.error("Add wishlist error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

const removeFromWishlist = async (req, res) => {
  try {
    const accountId = req.user.account_id;
    const id = req.params.id;

    await pool.query(
      `DELETE FROM tbl_wishlist WHERE wishlist_id = $1 AND account_id = $2`,
      [id, accountId],
    );

    res.json({ success: true, message: "Đã xóa khỏi danh sách yêu thích" });
  } catch (err) {
    console.error("Remove wishlist error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

const toggleWishlist = async (req, res) => {
  try {
    const accountId = req.user.account_id;
    const { product_id, service_id } = req.body;

    if (!product_id && !service_id) {
      return res
        .status(400)
        .json({ success: false, message: "Thiếu product_id hoặc service_id" });
    }

    if (service_id) {
      const checkRes = await pool.query(
        `SELECT * FROM tbl_wishlist WHERE account_id = $1 AND service_id = $2`,
        [accountId, service_id],
      );

      if (checkRes.rows.length > 0) {
        await pool.query(
          `DELETE FROM tbl_wishlist WHERE account_id = $1 AND service_id = $2`,
          [accountId, service_id],
        );
        return res.json({
          success: true,
          isWishlisted: false,
          message: "Đã xóa khỏi danh sách yêu thích",
        });
      } else {
        await pool.query(
          `INSERT INTO tbl_wishlist (account_id, service_id, updated_at) VALUES ($1, $2, CURRENT_TIMESTAMP) ON CONFLICT (account_id, service_id) DO NOTHING`,
          [accountId, service_id],
        );
        return res.json({
          success: true,
          isWishlisted: true,
          message: "Đã thêm vào danh sách yêu thích",
        });
      }
    } else {
      const checkRes = await pool.query(
        `SELECT * FROM tbl_wishlist WHERE account_id = $1 AND product_id = $2`,
        [accountId, product_id],
      );

      if (checkRes.rows.length > 0) {
        await pool.query(
          `DELETE FROM tbl_wishlist WHERE account_id = $1 AND product_id = $2`,
          [accountId, product_id],
        );
        return res.json({
          success: true,
          isWishlisted: false,
          message: "Đã xóa khỏi danh sách yêu thích",
        });
      } else {
        await pool.query(
          `INSERT INTO tbl_wishlist (account_id, product_id, updated_at) VALUES ($1, $2, CURRENT_TIMESTAMP) ON CONFLICT (account_id, product_id) DO NOTHING`,
          [accountId, product_id],
        );
        return res.json({
          success: true,
          isWishlisted: true,
          message: "Đã thêm vào danh sách yêu thích",
        });
      }
    }
  } catch (err) {
    console.error("Toggle wishlist error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

const checkWishlist = async (req, res) => {
  try {
    const accountId = req.user?.account_id;
    const productId = req.params.productId;
    if (!accountId || !productId) {
      return res.json({ success: true, isWishlisted: false });
    }

    const result = await pool.query(
      `SELECT * FROM tbl_wishlist WHERE account_id = $1 AND product_id = $2`,
      [accountId, productId],
    );

    res.json({ success: true, isWishlisted: result.rows.length > 0 });
  } catch (err) {
    console.error("Check wishlist error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

const checkServiceWishlist = async (req, res) => {
  try {
    const accountId = req.user?.account_id;
    const serviceId = req.params.serviceId;
    if (!accountId || !serviceId) {
      return res.json({ success: true, isWishlisted: false });
    }

    const result = await pool.query(
      `SELECT * FROM tbl_wishlist WHERE account_id = $1 AND service_id = $2`,
      [accountId, serviceId],
    );

    res.json({ success: true, isWishlisted: result.rows.length > 0 });
  } catch (err) {
    console.error("Check service wishlist error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  toggleWishlist,
  checkWishlist,
  checkServiceWishlist,
};
