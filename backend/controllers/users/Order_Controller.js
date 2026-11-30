const pool = require('../../db');
const { normalizeInvoiceData, saveOrderInvoice } = require('../../utils/orderInvoice');

const statusAliases = {
  all: [],
  pending: ['Chờ xác nhận', 'Mới đặt', 'Chờ duyệt'],
  confirmed: ['Đã xác nhận'],
  preparing: ['Đang chuẩn bị hàng', 'Đang xử lý', 'Đang chuẩn bị', 'Đang đóng gói'],
  delivering: ['Đang giao hàng', 'Đang vận chuyển', 'Đang giao'],
  completed: ['Hoàn thành', 'Thành công', 'Đã giao'],
  returned: ['Hoàn hàng', 'Đã hoàn hàng'],
  cancelled: ['Đã hủy', 'Đã huỷ', 'Đã hủy đơn'],
};

const invoiceEditableStatuses = new Set([
  'chờ xác nhận',
  'mới đặt',
  'chờ duyệt',
  'đã xác nhận',
]);

const isInvoiceEditableStatus = (statusName) => invoiceEditableStatuses.has(
  String(statusName || 'Chờ xác nhận').trim().toLowerCase(),
);

const getStatusPresentation = (statusName) => {
  const text = String(statusName || 'Chờ xác nhận').trim();
  const lowerText = text.toLowerCase();

  if (lowerText.includes('hủy')) return { key: 'cancelled', label: 'Đã hủy' };
  if (lowerText.includes('hoàn hàng')) return { key: 'returned', label: 'Hoàn hàng' };
  if (lowerText === 'chờ xác nhận' || lowerText === 'mới đặt' || lowerText === 'chờ duyệt') {
    return { key: 'pending', label: 'Chờ xác nhận' };
  }
  if (lowerText.includes('hoàn thành') || lowerText.includes('thành công') || lowerText.includes('đã giao')) {
    return { key: 'completed', label: 'Hoàn thành' };
  }
  if (lowerText.includes('giao hàng') || lowerText.includes('vận chuyển') || lowerText.includes('đang giao')) {
    return { key: 'delivering', label: 'Đang giao hàng' };
  }
  if (lowerText.includes('chuẩn bị') || lowerText.includes('xử lý') || lowerText.includes('đóng gói')) {
    return { key: 'preparing', label: 'Đang chuẩn bị hàng' };
  }
  if (lowerText === 'đã xác nhận') {
    return { key: 'confirmed', label: 'Đã xác nhận' };
  }
  return { key: 'pending', label: 'Chờ xác nhận' };
};

const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('vi-VN');
};

const getImageUrl = (image) => {
  if (!image) return '';
  return image;
};

const getUserOrders = async (req, res) => {
  const user = req.user;
  if (!user || (!user.phone && !user.email && !user.username)) {
    return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập' });
  }

  const requestedStatus = typeof req.query.status === 'string'
    ? req.query.status.trim().toLowerCase()
    : 'all';
  const statusKey = Object.prototype.hasOwnProperty.call(statusAliases, requestedStatus)
    ? requestedStatus
    : 'all';
  const statusNames = statusAliases[statusKey];

  const identityValues = [];
  const identityConditions = [];
  const addIdentity = (column, value, comparison = '=') => {
    if (!value) return;
    identityValues.push(value);
    identityConditions.push(`order_row.${column} ${comparison} $${identityValues.length}`);
  };

  addIdentity('account_id', user.account_id);
  addIdentity('phone', user.phone);
  addIdentity('createdby', user.email, 'ILIKE');
  addIdentity('createdby', user.username, 'ILIKE');

  if (identityConditions.length === 0) {
    return res.json({ success: true, orders: [] });
  }

  const statusParameter = identityValues.length + 1;
  const query = `
    SELECT
      order_row.order_id,
      order_row.customername,
      order_row.phone,
      order_row.address,
      order_row.totalamount,
      order_row.quantity,
      order_row.createddate,
      COALESCE(
        to_jsonb(order_row)->>'paymentmethod',
        to_jsonb(order_row)->>'PaymentMethod',
        to_jsonb(order_row)->>'payment_method'
      ) AS paymentmethod,
      COALESCE(current_status.name, 'Chờ xác nhận') AS latest_status,
      current_status.statusdate,
      COALESCE(order_items.items, '[]'::json) AS items
    FROM tbl_order order_row
    LEFT JOIN LATERAL (
      SELECT status.name, status.statusdate
      FROM tbl_orderstatus status
      WHERE status.order_id = order_row.order_id
      ORDER BY status.statusdate DESC NULLS LAST, status.orderstatus_id DESC
      LIMIT 1
    ) current_status ON true
    LEFT JOIN LATERAL (
      SELECT json_agg(
        json_build_object(
          'id', detail.orderdetail_id,
          'product_id', detail.product_id,
          'product_name', COALESCE(product.name, 'Sản phẩm'),
          'image_url', COALESCE(product.imagemain, ''),
          'brand_name', COALESCE(brand.brandname, 'Thương hiệu'),
          'price', detail.price,
          'quantity', detail.quantity,
          'size', COALESCE(product.size, '')
        )
        ORDER BY detail.orderdetail_id
      ) AS items
      FROM tbl_orderdetail detail
      LEFT JOIN tbl_product product ON product.product_id = detail.product_id
      LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id
      WHERE detail.order_id = order_row.order_id
    ) order_items ON true
    WHERE (${identityConditions.join(' OR ')})
      AND (
        $${statusParameter}::text[] = '{}'::text[]
        OR COALESCE(current_status.name, 'Chờ xác nhận') = ANY($${statusParameter}::text[])
      )
    ORDER BY order_row.createddate DESC NULLS LAST, order_row.order_id DESC
  `;

  try {
    const result = await pool.query(query, [...identityValues, statusNames]);
    const orders = result.rows.map((order) => {
      const presentation = getStatusPresentation(order.latest_status);
      const createdDate = order.createddate ? new Date(order.createddate) : null;
      const deliveryRange = createdDate && !Number.isNaN(createdDate.getTime())
        ? `${formatDate(createdDate)} - ${formatDate(new Date(createdDate.getTime() + 3 * 24 * 60 * 60 * 1000))}`
        : '13/11/2026 - 16/11/2026';
      const items = Array.isArray(order.items) ? order.items.map((item) => ({
        ...item,
        price: Number(item.price || 0),
        quantity: Number(item.quantity || 0),
        image: item.image_url,
        brand: item.brand_name,
        name: item.product_name,
        variant: item.size || 'Tiêu chuẩn',
      })) : [];

      return {
        ...order,
        totalamount: Number(order.totalamount || 0),
        quantity: Number(order.quantity || 0),
        latest_status: presentation.label,
        statusdate: order.statusdate,
        status: presentation.key,
        statusText: presentation.label,
        id: String(order.order_id),
        code: `#${order.order_id}`,
        totalPrice: Number(order.totalamount || 0),
        itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
        deliveryDate: deliveryRange,
        items,
      };
    });

    return res.json({ success: true, orders });
  } catch (error) {
    console.error('Fetch user orders error:', error);
    return res.status(500).json({ success: false, message: 'Không thể tải danh sách đơn hàng' });
  }
};

const getOrderById = async (req, res) => {
  try {
    const user = req.user;
    if (!user || (!user.phone && !user.email && !user.username && !user.account_id)) {
      return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập' });
    }

    const rawOrderId = String(req.params.id || '').trim();
    const orderIdValue = rawOrderId.replace(/^#/, '');
    if (!/^[1-9]\d*$/.test(orderIdValue)) {
      return res.status(400).json({ success: false, message: 'Mã đơn hàng không hợp lệ' });
    }

    const orderIdNum = Number.parseInt(orderIdValue, 10);
    const cleanOrderId = String(rawOrderId).replace(/^#/, '');

    const identityValues = [orderIdNum, cleanOrderId, rawOrderId];
    const identityConditions = [];
    const addIdentity = (column, value, comparison = '=') => {
      if (value !== undefined && value !== null && value !== '') {
        identityValues.push(value);
        identityConditions.push(`order_row.${column} ${comparison} $${identityValues.length}`);
      }
    };

    addIdentity('account_id', user.account_id);
    addIdentity('phone', user.phone);
    addIdentity('createdby', user.email, 'ILIKE');
    addIdentity('createdby', user.username, 'ILIKE');

    const ownershipClause = identityConditions.length > 0
      ? `AND (${identityConditions.join(' OR ')})`
      : '';

    const query = `
      SELECT
        order_row.order_id,
        order_row.customername,
        order_row.phone,
        order_row.address,
        order_row.totalamount,
        order_row.quantity,
        order_row.createddate,
        COALESCE(
          to_jsonb(order_row)->>'paymentmethod',
          to_jsonb(order_row)->>'PaymentMethod',
          to_jsonb(order_row)->>'payment_method',
          'COD'
        ) AS paymentmethod,
        (
          SELECT json_build_object(
            'type', invoice.invoice_type,
            'tax_code', invoice.tax_code,
            'company_name', invoice.company_name,
            'company_address', CASE WHEN invoice.invoice_type = 'company' THEN invoice.address ELSE '' END,
            'personal_name', invoice.full_name,
            'cccd', invoice.id_card_number,
            'phone', invoice.phone_number,
            'personal_address', CASE WHEN invoice.invoice_type = 'personal' THEN invoice.address ELSE '' END,
            'email', invoice.email
          )
          FROM tbl_orderinvoice invoice
          WHERE invoice.order_id = order_row.order_id
        ) AS invoice,
        COALESCE(current_status.name, 'Chờ xác nhận') AS latest_status,
        current_status.statusdate,
        current_status.description AS status_description,
        COALESCE(order_items.items, '[]'::json) AS items
      FROM tbl_order order_row
      LEFT JOIN LATERAL (
        SELECT status.name, status.statusdate, status.description
        FROM tbl_orderstatus status
        WHERE status.order_id = order_row.order_id
        ORDER BY status.statusdate DESC NULLS LAST, status.orderstatus_id DESC
        LIMIT 1
      ) current_status ON true
      LEFT JOIN LATERAL (
        SELECT json_agg(
          json_build_object(
            'id', detail.orderdetail_id,
            'product_id', detail.product_id,
            'product_name', COALESCE(product.name, 'Sản phẩm'),
            'image_url', COALESCE(product.imagemain, ''),
            'brand_name', COALESCE(brand.brandname, 'Thương hiệu'),
            'price', detail.price,
            'quantity', detail.quantity,
            'size', COALESCE(product.size, '')
          )
          ORDER BY detail.orderdetail_id
        ) AS items
        FROM tbl_orderdetail detail
        LEFT JOIN tbl_product product ON product.product_id = detail.product_id
        LEFT JOIN tbl_brand brand ON brand.brand_id = product.brand_id
        WHERE detail.order_id = order_row.order_id
      ) order_items ON true
      WHERE (order_row.order_id = $1 OR order_row.order_id::text = $2 OR order_row.order_id::text = $3)
        ${ownershipClause}
    `;

    const result = await pool.query(query, identityValues);
    if (!result.rows[0]) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng' });
    }

    const order = result.rows[0];
    const presentation = getStatusPresentation(order.latest_status);
    const createdDate = order.createddate ? new Date(order.createddate) : null;
    const deliveryRange = createdDate && !Number.isNaN(createdDate.getTime())
      ? `${formatDate(createdDate)} - ${formatDate(new Date(createdDate.getTime() + 3 * 24 * 60 * 60 * 1000))}`
      : '13/11/2026 - 16/11/2026';

    const items = Array.isArray(order.items) ? order.items.map((item) => ({
      ...item,
      price: Number(item.price || 0),
      quantity: Number(item.quantity || 0),
      image: getImageUrl(item.image_url),
      brand: item.brand_name,
      name: item.product_name,
      variant: item.size || 'Tiêu chuẩn',
    })) : [];

    const formattedOrder = {
      ...order,
      totalamount: Number(order.totalamount || 0),
      quantity: Number(order.quantity || 0),
      latest_status: presentation.label,
      status: presentation.key,
      statusText: presentation.label,
      invoiceEditable: isInvoiceEditableStatus(order.latest_status),
      id: String(order.order_id),
      code: `#${order.order_id}`,
      totalPrice: Number(order.totalamount || 0),
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
      deliveryDate: deliveryRange,
      createdDateFormatted: createdDate && !Number.isNaN(createdDate.getTime())
        ? createdDate.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
        : '',
      deliveryDateRange: deliveryRange,
      paymentMethodName: order.paymentmethod || 'Thanh toán khi nhận hàng',
      cancellationReason: order.status_description || (presentation.key === 'cancelled' ? 'Không có nhu cầu đặt hàng' : null),
      items,
    };

    return res.json({ success: true, order: formattedOrder });
  } catch (error) {
    console.error('Fetch order detail error:', error);
    return res.status(500).json({ success: false, message: 'Không thể tải chi tiết đơn hàng: ' + error.message });
  }
};

const updateOrderInvoice = async (req, res) => {
  const accountId = Number(req.user?.account_id);
  const rawOrderId = String(req.params.id || '').trim();
  if (!/^[1-9]\d*$/.test(rawOrderId)) {
    return res.status(400).json({ success: false, message: 'Mã đơn hàng không hợp lệ' });
  }
  const orderId = Number(rawOrderId);
  if (!Number.isInteger(accountId) || accountId < 1) {
    return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập' });
  }
  if (!Number.isSafeInteger(orderId)) {
    return res.status(400).json({ success: false, message: 'Mã đơn hàng không hợp lệ' });
  }

  const { invoice, error: invoiceError } = normalizeInvoiceData(req.body);
  if (invoiceError || !invoice) {
    return res.status(400).json({
      success: false,
      message: invoiceError || 'Vui lòng nhập thông tin hóa đơn',
    });
  }

  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;

    const identityValues = [orderId];
    const identityConditions = [];
    const addIdentity = (column, value, comparison = '=') => {
      if (value === undefined || value === null || value === '') return;
      identityValues.push(value);
      identityConditions.push(`order_row.${column} ${comparison} $${identityValues.length}`);
    };

    addIdentity('account_id', accountId);
    addIdentity('phone', req.user?.phone);
    addIdentity('createdby', req.user?.email, 'ILIKE');
    addIdentity('createdby', req.user?.username, 'ILIKE');

    const orderResult = await client.query(
      `SELECT order_row.order_id
       FROM tbl_order order_row
       WHERE order_row.order_id = $1
         AND (${identityConditions.join(' OR ')})
       FOR UPDATE`,
      identityValues,
    );
    if (!orderResult.rows.length) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng' });
    }

    const statusResult = await client.query(
      `SELECT name
       FROM tbl_orderstatus
       WHERE order_id = $1
       ORDER BY statusdate DESC NULLS LAST, orderstatus_id DESC
       LIMIT 1`,
      [orderId],
    );
    if (!isInvoiceEditableStatus(statusResult.rows[0]?.name)) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(400).json({
        success: false,
        message: 'Chỉ có thể cập nhật hóa đơn khi đơn hàng ở trạng thái Chờ xác nhận hoặc Đã xác nhận',
      });
    }

    const savedInvoice = await saveOrderInvoice(client, orderId, accountId, invoice);
    await client.query('COMMIT');
    transactionStarted = false;
    return res.json({ success: true, invoice: savedInvoice });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Lỗi rollback cập nhật hóa đơn:', rollbackError);
      }
    }
    console.error('Update order invoice error:', error);
    return res.status(500).json({ success: false, message: 'Không thể cập nhật thông tin hóa đơn' });
  } finally {
    if (client) client.release();
  }
};


const cancelOrder = async (req, res) => {
  try {
    if (!req.user?.account_id) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const orderResult = await pool.query(
      `SELECT order_id
       FROM tbl_order
       WHERE order_id = $1
         AND (account_id = $2 OR phone = $3 OR createdby ILIKE $4 OR createdby ILIKE $5)`,
      [req.params.id, req.user.account_id, req.user.phone, req.user.email || '', req.user.username || ''],
    );
    if (!orderResult.rows[0]) return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng' });

    const statusResult = await pool.query(
      `SELECT name FROM tbl_orderstatus
       WHERE order_id = $1
       ORDER BY statusdate DESC NULLS LAST, orderstatus_id DESC
       LIMIT 1`,
      [req.params.id],
    );
    const latestStatus = statusResult.rows[0]?.name || 'Chờ xác nhận';
    const cancellableStatuses = ['chờ xác nhận', 'mới đặt', 'chờ duyệt', 'đã xác nhận', 'đang chuẩn bị hàng', 'đang xử lý', 'đang đóng gói'];
    if (!cancellableStatuses.some((status) => latestStatus.toLowerCase().includes(status))) {
      return res.status(400).json({ success: false, message: 'Không thể hủy đơn hàng ở trạng thái hiện tại' });
    }

    const { reason } = req.body || {};
    const cancelReason = reason ? String(reason).trim() : 'Không có nhu cầu mua nữa';

    await pool.query(
      `INSERT INTO tbl_orderstatus (order_id, name, statusdate, description)
       VALUES ($1, $2, NOW(), $3)`,
      [req.params.id, 'Đã hủy', cancelReason],
    );
    return res.json({ success: true, message: 'Đã hủy thành công' });
  } catch (error) {
    console.error('Cancel user order error:', error);
    return res.status(500).json({ success: false, message: 'Không thể hủy đơn hàng' });
  }
};

module.exports = { getUserOrders, getOrderById, updateOrderInvoice, cancelOrder };
