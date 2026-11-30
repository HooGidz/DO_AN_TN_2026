const pool = require('../../db');
const { normalizeInvoiceData, saveOrderInvoice } = require('../../utils/orderInvoice');

const getUserAddresses = async (req, res) => {
  try {
    const userId = req.user?.account_id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const query = `
      SELECT address_id, account_id, recipient_name, phone_number,
             CASE LOWER(address_type)
               WHEN 'home' THEN 'Nhà riêng'
               WHEN 'office' THEN 'Cơ quan'
               ELSE address_type
             END AS address_type,
             detailed_address, ward_name, '' AS district_name, province_name, is_default 
      FROM tbl_accountaddress 
      WHERE account_id = $1 
      ORDER BY is_default DESC, address_id DESC
    `;
    const result = await pool.query(query, [userId]);
    res.json({ success: true, addresses: result.rows });
  } catch (err) {
    console.error('Error fetching user addresses:', err);
    res.status(500).json({ success: false, message: 'Lỗi server khi lấy danh sách địa chỉ' });
  }
};

const addAccountAddress = async (req, res) => {
  try {
    const userId = req.user?.account_id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const {
      recipient_name,
      phone_number,
      address_type,
      detailed_address,
      ward_name,
      province_name,
      is_default
    } = req.body;

    if (!recipient_name || !phone_number || !detailed_address || !ward_name || !province_name) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền đầy đủ thông tin bắt buộc' });
    }

    const addressCount = await pool.query(
      'SELECT COUNT(*)::int AS count FROM tbl_accountaddress WHERE account_id = $1',
      [userId],
    );
    const shouldBeDefault = Boolean(is_default) || addressCount.rows[0].count === 0;

    if (shouldBeDefault) {
      await pool.query('UPDATE tbl_accountaddress SET is_default = false WHERE account_id = $1', [userId]);
    }

    const insertQuery = `
      INSERT INTO tbl_accountaddress (
        account_id, recipient_name, phone_number, address_type, 
        detailed_address, ward_name, province_name, is_default
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING address_id, account_id, recipient_name, phone_number,
                CASE LOWER(address_type)
                  WHEN 'home' THEN 'Nhà riêng'
                  WHEN 'office' THEN 'Cơ quan'
                  ELSE address_type
                END AS address_type,
                detailed_address, ward_name, '' AS district_name, province_name, is_default
    `;

    const values = [
      userId,
      recipient_name,
      phone_number,
      address_type || 'Nhà riêng',
      detailed_address,
      ward_name || '',
      province_name,
      shouldBeDefault
    ];

    const result = await pool.query(insertQuery, values);
    res.json({ success: true, address: result.rows[0] });
  } catch (err) {
    console.error('Error adding user address:', err);
    res.status(500).json({ success: false, message: 'Lỗi server khi thêm địa chỉ' });
  }
};

const createOrder = async (req, res) => {
  const { customername, phone, address, paymentmethod, items, invoice: rawInvoice } = req.body || {};
  const normalizedCustomerName = typeof customername === 'string' ? customername.trim() : '';
  const normalizedPhone = typeof phone === 'string' ? phone.trim() : '';
  const normalizedAddress = typeof address === 'string' ? address.trim() : '';

  if (!normalizedCustomerName || !normalizedPhone || !normalizedAddress) {
    return res.status(400).json({
      success: false,
      message: 'Vui lòng nhập đầy đủ tên người nhận, số điện thoại và địa chỉ',
    });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, message: 'Giỏ hàng trống' });
  }

  const { invoice, error: invoiceError } = normalizeInvoiceData(rawInvoice);
  if (invoiceError) {
    return res.status(400).json({ success: false, message: invoiceError });
  }

  const normalizedItems = items.map((item) => ({
    productId: Number(item?.product_id ?? item?.id),
    price: Number(item?.price),
    quantity: Number(item?.quantity),
  }));
  const invalidItem = normalizedItems.find(
    (item) =>
      !Number.isInteger(item.productId) ||
      item.productId <= 0 ||
      !Number.isFinite(item.price) ||
      item.price < 0 ||
      !Number.isInteger(item.quantity) ||
      item.quantity <= 0,
  );

  if (invalidItem) {
    return res.status(400).json({
      success: false,
      message: 'Sản phẩm trong giỏ hàng không hợp lệ (giá, số lượng hoặc mã sản phẩm)',
    });
  }

  const userId = req.user?.account_id;
  if (!Number.isInteger(Number(userId))) {
    return res.status(401).json({ success: false, message: 'Phiên đăng nhập không hợp lệ' });
  }

  let client;
  let transactionStarted = false;
  let currentStep = 'validate payload';
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;

    const totalAmount = normalizedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const totalQuantity = normalizedItems.reduce((sum, item) => sum + item.quantity, 0);
    const createdBy = String(req.user?.username || req.user?.email || 'GUEST').trim() || 'GUEST';

    const orderInsert = `
      INSERT INTO tbl_order (customername, phone, address, totalamount, quantity, createddate, createdby, modifieddate, modifiedby, paymentmethod, ispaid, account_id)
      VALUES ($1, $2, $3, $4, $5, NOW(), $6, NOW(), $6, $7, $8, $9)
      RETURNING order_id
    `;
    const orderValues = [
      normalizedCustomerName,
      normalizedPhone,
      normalizedAddress,
      totalAmount,
      totalQuantity,
      createdBy,
      typeof paymentmethod === 'string' && paymentmethod.trim() ? paymentmethod.trim() : 'cod',
      false,
      userId,
    ];
    currentStep = 'insert tbl_order';
    const orderResult = await client.query(orderInsert, orderValues);
    const orderId = orderResult.rows[0]?.order_id;
    if (!orderId) {
      throw new Error('Không tạo được order_id từ tbl_order');
    }

    currentStep = 'insert tbl_orderdetail';
    for (const item of normalizedItems) {
      await client.query(
        'INSERT INTO tbl_orderdetail (order_id, product_id, price, quantity) VALUES ($1, $2, $3, $4)',
        [orderId, item.productId, item.price, item.quantity],
      );
    }

    currentStep = 'insert tbl_orderstatus';
    await client.query(
      'INSERT INTO tbl_orderstatus (order_id, name, statusdate, description) VALUES ($1, $2, NOW(), $3)',
      [orderId, 'Chờ xác nhận', 'Đơn hàng đã được đặt thành công và đang chờ cửa hàng xác nhận.']
    );

    if (invoice) {
      currentStep = 'insert tbl_orderinvoice';
      await saveOrderInvoice(client, orderId, userId, invoice);
    }

    currentStep = 'commit transaction';
    await client.query('COMMIT');
    res.status(201).json({ success: true, message: 'Đặt hàng thành công!', order_id: orderId });
  } catch (err) {
    if (client && transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Lỗi rollback transaction đặt hàng:', rollbackError);
      }
    }
    console.error('Lỗi đặt hàng detail:', { step: currentStep, error: err });
    res.status(500).json({ success: false, message: 'Lỗi server khi đặt hàng: ' + err.message });
  } finally {
    if (client) client.release();
  }
};

module.exports = {
  getUserAddresses,
  addAccountAddress,
  createOrder
};
