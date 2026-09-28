const pool = require('../../db');

const defaultStatuses = ['Chờ xác nhận', 'Đã xác nhận', 'Đang xử lý', 'Đang giao hàng', 'Hoàn thành', 'Đã hủy'];
const isValidId = (value) => /^[1-9]\d*$/.test(String(value));

const getOrderStatuses = async (client = pool) => {
	const result = await client.query('SELECT DISTINCT name FROM tbl_orderstatus WHERE name IS NOT NULL ORDER BY name');
	return [...new Set([...defaultStatuses, ...result.rows.map((row) => row.name)])];
};

const getOrders = async (req, res) => {
	const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
	const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
	const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
	const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
	const offset = (page - 1) * limit;
	const from = `FROM tbl_order order_row
		LEFT JOIN LATERAL (
			SELECT status.name FROM tbl_orderstatus status
			WHERE status.order_id = order_row.order_id
			ORDER BY status.statusdate DESC, status.orderstatus_id DESC LIMIT 1
		) current_status ON true
		WHERE ($1 = '' OR order_row.customername ILIKE '%' || $1 || '%' OR order_row.phone ILIKE '%' || $1 || '%' OR order_row.order_id::text = $1)
		AND ($2 = '' OR current_status.name = $2)`;

	try {
		const [orders, count, statuses] = await Promise.all([
			pool.query(
				`SELECT order_row.order_id, order_row.customername, order_row.phone, order_row.address,
					order_row.totalamount, order_row.quantity, order_row.createddate,
					current_status.name AS status_name,
					(SELECT COUNT(*)::integer FROM tbl_orderdetail detail WHERE detail.order_id = order_row.order_id) AS item_count
					${from}
					ORDER BY order_row.createddate DESC NULLS LAST, order_row.order_id DESC
					LIMIT $3 OFFSET $4`,
				[search, status, limit, offset]
			),
			pool.query(`SELECT COUNT(*)::integer AS total ${from}`, [search, status]),
			getOrderStatuses(),
		]);
		res.json({ orders: orders.rows, total: count.rows[0].total, page, limit, statuses });
	} catch (error) {
		console.error(error.message);
		res.status(500).json({ message: 'Không thể tải danh sách đơn hàng' });
	}
};

const getOrderById = async (req, res) => {
	if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Mã đơn hàng không hợp lệ' });
	try {
		const orderResult = await pool.query(
			`SELECT order_row.order_id, order_row.customername, order_row.phone, order_row.address,
				order_row.totalamount, order_row.quantity, order_row.createddate,
				current_status.name AS status_name
			 FROM tbl_order order_row
			 LEFT JOIN LATERAL (
				SELECT status.name FROM tbl_orderstatus status
				WHERE status.order_id = order_row.order_id
				ORDER BY status.statusdate DESC, status.orderstatus_id DESC LIMIT 1
			 ) current_status ON true
			 WHERE order_row.order_id = $1`,
			[req.params.id]
		);
		if (!orderResult.rows[0]) return res.status(404).json({ message: 'Không tìm thấy đơn hàng' });

		const [details, history] = await Promise.all([
			pool.query(
				`SELECT detail.orderdetail_id, detail.product_id, detail.price, detail.quantity,
					COALESCE(product.name, 'Sản phẩm không còn tồn tại') AS product_name
				 FROM tbl_orderdetail detail
				 LEFT JOIN tbl_product product ON product.product_id = detail.product_id
				 WHERE detail.order_id = $1 ORDER BY detail.orderdetail_id`,
				[req.params.id]
			),
			pool.query(
				'SELECT name, statusdate, description FROM tbl_orderstatus WHERE order_id = $1 ORDER BY statusdate DESC, orderstatus_id DESC',
				[req.params.id]
			),
		]);
		res.json({ order: orderResult.rows[0], details: details.rows, status_history: history.rows });
	} catch (error) {
		console.error(error.message);
		res.status(500).json({ message: 'Không thể tải thông tin đơn hàng' });
	}
};

const updateOrderStatus = async (req, res) => {
	if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Mã đơn hàng không hợp lệ' });
	const status = typeof req.body.status === 'string' ? req.body.status.trim() : '';
	const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
	if (!status) return res.status(400).json({ message: 'Vui lòng chọn trạng thái đơn hàng' });
	if (description.length > 500) return res.status(400).json({ message: 'Ghi chú không được vượt quá 500 ký tự' });

	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const statuses = await getOrderStatuses(client);
		if (!statuses.includes(status)) {
			await client.query('ROLLBACK');
			return res.status(400).json({ message: 'Trạng thái đơn hàng không hợp lệ' });
		}
		const order = await client.query('SELECT order_id FROM tbl_order WHERE order_id = $1 FOR UPDATE', [req.params.id]);
		if (!order.rows[0]) {
			await client.query('ROLLBACK');
			return res.status(404).json({ message: 'Không tìm thấy đơn hàng' });
		}
		const latestStatus = await client.query(
			'SELECT name FROM tbl_orderstatus WHERE order_id = $1 ORDER BY statusdate DESC, orderstatus_id DESC LIMIT 1',
			[req.params.id]
		);
		if (latestStatus.rows[0]?.name === status) {
			await client.query('ROLLBACK');
			return res.status(409).json({ message: 'Đơn hàng đang ở trạng thái này' });
		}
		await client.query(
			'INSERT INTO tbl_orderstatus (order_id, name, statusdate, description) VALUES ($1, $2, CURRENT_TIMESTAMP, $3)',
			[req.params.id, status, description || null]
		);
		await client.query('COMMIT');
		res.json({ message: 'Đã cập nhật trạng thái đơn hàng' });
	} catch (error) {
		await client.query('ROLLBACK').catch(() => {});
		console.error(error.message);
		res.status(500).json({ message: 'Không thể cập nhật trạng thái đơn hàng' });
	} finally {
		client.release();
	}
};

module.exports = { getOrders, getOrderById, updateOrderStatus };