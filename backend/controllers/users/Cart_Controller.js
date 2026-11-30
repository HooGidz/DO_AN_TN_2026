const pool = require("../../db");
const { verifyToken } = require("../../utils/auth");
const ensureCart = async () => {
  await pool.query(
    `CREATE TABLE IF NOT EXISTS tbl_cart (id SERIAL PRIMARY KEY, user_id INT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);`,
  );
  await pool.query(
    `CREATE TABLE IF NOT EXISTS tbl_cartitem (id SERIAL PRIMARY KEY, cart_id INT REFERENCES tbl_cart(id) ON DELETE CASCADE, product_id INT REFERENCES tbl_product(product_id) ON DELETE CASCADE, quantity INT DEFAULT 1, price DECIMAL(12,2) DEFAULT 0, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);`,
  );
};
const getUid = (req) => {
  const [s, t] = (req.get("authorization") || "").split(" ");
  if (s === "Bearer" && t) {
    const c = verifyToken(t);
    if (c && c.sub) return c.sub;
  }
  return null;
};
const getCart = async (req, res) => {
  try {
    await ensureCart();
    const uid = getUid(req);
    const gid = req.query.cart_id || req.headers["x-cart-id"];
    let q = uid
      ? `SELECT * FROM tbl_cart WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1`
      : gid
        ? `SELECT * FROM tbl_cart WHERE id = $1 AND user_id IS NULL LIMIT 1`
        : null;
    let v = uid ? [uid] : gid ? [gid] : [];
    if (!q)
      return res.json({
        success: true,
        cart: { id: null, items: [] },
        totalCount: 0,
        totalPrice: 0,
      });
    const cres = await pool.query(q, v);
    if (cres.rows.length === 0)
      return res.json({
        success: true,
        cart: { id: null, items: [] },
        totalCount: 0,
        totalPrice: 0,
      });
    const cart = cres.rows[0];
    const ires = await pool.query(
      `SELECT ci.id AS cart_item_id, ci.quantity, ci.price, p.product_id, p.name, p.alias, p.imagemain AS image, p.price AS original_price, p.pricesale AS price_sale, b.brandname AS brand FROM tbl_cartitem ci JOIN tbl_product p ON p.product_id = ci.product_id LEFT JOIN tbl_brand b ON b.brand_id = p.brand_id WHERE ci.cart_id = $1 ORDER BY ci.created_at DESC`,
      [cart.id],
    );
    const items = ires.rows.map((i) => ({
      id: i.product_id,
      cart_item_id: i.cart_item_id,
      name: i.name,
      alias: i.alias,
      image: i.image,
      price: Number(i.price_sale ?? i.price ?? i.original_price ?? 0),
      originalPrice: Number(i.original_price ?? i.price ?? 0),
      brand: i.brand || "HOOGI",
      quantity: Number(i.quantity),
    }));
    res.json({
      success: true,
      cart: { id: cart.id, user_id: cart.user_id, items },
      totalCount: items.reduce((s, i) => s + i.quantity, 0),
      totalPrice: items.reduce((s, i) => s + i.price * i.quantity, 0),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const addToCart = async (req, res) => {
  try {
    await ensureCart();
    const uid = getUid(req);
    const { product_id, quantity = 1, price, guest_cart_id } = req.body;
    if (!product_id)
      return res
        .status(400)
        .json({ success: false, message: "Missing product_id" });
    const pres = await pool.query(
      "SELECT price, pricesale FROM tbl_product WHERE product_id = $1",
      [product_id],
    );
    if (pres.rows.length === 0)
      return res.status(404).json({ success: false, message: "Not found" });
    const p = pres.rows[0];
    const up =
      price !== undefined ? Number(price) : Number(p.pricesale ?? p.price ?? 0);
    const qty = Math.max(1, parseInt(quantity, 10) || 1);
    let cid = null;
    if (uid) {
      const uc = await pool.query(
        "SELECT id FROM tbl_cart WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1",
        [uid],
      );
      if (uc.rows.length > 0) cid = uc.rows[0].id;
      else {
        const nc = await pool.query(
          "INSERT INTO tbl_cart (user_id) VALUES ($1) RETURNING id",
          [uid],
        );
        cid = nc.rows[0].id;
      }
    } else if (guest_cart_id) {
      const gc = await pool.query(
        "SELECT id FROM tbl_cart WHERE id = $1 AND user_id IS NULL LIMIT 1",
        [guest_cart_id],
      );
      if (gc.rows.length > 0) cid = gc.rows[0].id;
    }
    if (!cid) {
      const nc = await pool.query(
        "INSERT INTO tbl_cart (user_id) VALUES ($1) RETURNING id",
        [uid || null],
      );
      cid = nc.rows[0].id;
    }
    const ex = await pool.query(
      "SELECT id, quantity FROM tbl_cartitem WHERE cart_id = $1 AND product_id = $2",
      [cid, product_id],
    );
    if (ex.rows.length > 0)
      await pool.query(
        "UPDATE tbl_cartitem SET quantity = $1, price = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3",
        [ex.rows[0].quantity + qty, up, ex.rows[0].id],
      );
    else
      await pool.query(
        "INSERT INTO tbl_cartitem (cart_id, product_id, quantity, price) VALUES ($1, $2, $3, $4)",
        [cid, product_id, qty, up],
      );
    await pool.query(
      "UPDATE tbl_cart SET updated_at = CURRENT_TIMESTAMP WHERE id = $1",
      [cid],
    );
    req.headers["x-cart-id"] = String(cid);
    return getCart(req, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const updateQuantity = async (req, res) => {
  try {
    await ensureCart();
    const { product_id, quantity, cart_id } = req.body;
    const uid = getUid(req);
    if (!product_id || quantity === undefined)
      return res
        .status(400)
        .json({ success: false, message: "Missing fields" });
    let cid = cart_id;
    if (uid) {
      const uc = await pool.query(
        "SELECT id FROM tbl_cart WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1",
        [uid],
      );
      if (uc.rows.length > 0) cid = uc.rows[0].id;
    }
    if (!cid)
      return res
        .status(400)
        .json({ success: false, message: "Cart not found" });
    const nq = parseInt(quantity, 10);
    if (nq <= 0)
      await pool.query(
        "DELETE FROM tbl_cartitem WHERE cart_id = $1 AND product_id = $2",
        [cid, product_id],
      );
    else
      await pool.query(
        "UPDATE tbl_cartitem SET quantity = $1, updated_at = CURRENT_TIMESTAMP WHERE cart_id = $2 AND product_id = $3",
        [nq, cid, product_id],
      );
    await pool.query(
      "UPDATE tbl_cart SET updated_at = CURRENT_TIMESTAMP WHERE id = $1",
      [cid],
    );
    req.headers["x-cart-id"] = String(cid);
    return getCart(req, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const removeFromCart = async (req, res) => {
  try {
    await ensureCart();
    const pid = req.params.productId;
    const { cart_id } = req.query;
    const uid = getUid(req);
    let cid = cart_id;
    if (uid) {
      const uc = await pool.query(
        "SELECT id FROM tbl_cart WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1",
        [uid],
      );
      if (uc.rows.length > 0) cid = uc.rows[0].id;
    }
    if (!cid)
      return res
        .status(400)
        .json({ success: false, message: "Cart not found" });
    await pool.query(
      "DELETE FROM tbl_cartitem WHERE cart_id = $1 AND product_id = $2",
      [cid, pid],
    );
    await pool.query(
      "UPDATE tbl_cart SET updated_at = CURRENT_TIMESTAMP WHERE id = $1",
      [cid],
    );
    req.headers["x-cart-id"] = String(cid);
    return getCart(req, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const clearCart = async (req, res) => {
  try {
    await ensureCart();
    const { cart_id } = req.body;
    const uid = getUid(req);
    let cid = cart_id;
    if (uid) {
      const uc = await pool.query(
        "SELECT id FROM tbl_cart WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1",
        [uid],
      );
      if (uc.rows.length > 0) cid = uc.rows[0].id;
    }
    if (cid) {
      await pool.query("DELETE FROM tbl_cartitem WHERE cart_id = $1", [cid]);
      await pool.query(
        "UPDATE tbl_cart SET updated_at = CURRENT_TIMESTAMP WHERE id = $1",
        [cid],
      );
    }
    res.json({
      success: true,
      cart: { id: cid, items: [] },
      totalCount: 0,
      totalPrice: 0,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const mergeCart = async (req, res) => {
  try {
    await ensureCart();
    const uid = getUid(req);
    const { items } = req.body; // guest cart items [{ product_id, quantity, price }]
    if (!uid) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    // Find or create user cart
    let ucRes = await pool.query(
      `SELECT * FROM tbl_cart WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1`,
      [uid],
    );
    let userCartId;
    if (ucRes.rows.length === 0) {
      const newUc = await pool.query(
        `INSERT INTO tbl_cart (user_id) VALUES ($1) RETURNING id`,
        [uid],
      );
      userCartId = newUc.rows[0].id;
    } else {
      userCartId = ucRes.rows[0].id;
    }

    if (Array.isArray(items) && items.length > 0) {
      for (const item of items) {
        const prodId = item.product_id || item.id;
        const qty = Number(item.quantity || 1);
        if (!prodId) continue;

        // Check if item exists in user cart
        const existing = await pool.query(
          `SELECT * FROM tbl_cartitem WHERE cart_id = $1 AND product_id = $2`,
          [userCartId, prodId],
        );

        if (existing.rows.length > 0) {
          const newQty = existing.rows[0].quantity + qty;
          await pool.query(
            `UPDATE tbl_cartitem SET quantity = $1, updated_at = CURRENT_TIMESTAMP WHERE cart_id = $2 AND product_id = $3`,
            [newQty, userCartId, prodId],
          );
        } else {
          // get price from product if not provided
          let price = item.price;
          if (price === undefined || price === null) {
            const pres = await pool.query(
              `SELECT price, pricesale FROM tbl_product WHERE product_id = $1`,
              [prodId],
            );
            if (pres.rows.length > 0) {
              price = pres.rows[0].pricesale ?? pres.rows[0].price ?? 0;
            } else {
              price = 0;
            }
          }
          await pool.query(
            `INSERT INTO tbl_cartitem (cart_id, product_id, quantity, price) VALUES ($1, $2, $3, $4)`,
            [userCartId, prodId, qty, price],
          );
        }
      }
      await pool.query(
        `UPDATE tbl_cart SET updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [userCartId],
      );
    }

    req.headers["x-cart-id"] = String(userCartId);
    return getCart(req, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  getCart,
  addToCart,
  mergeCart,
  updateQuantity,
  removeFromCart,
  clearCart,
};
