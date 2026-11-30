const pool = require('../../db');

const defaultStatuses = ['Chờ xác nhận', 'Đã xác nhận', 'Đang chuẩn bị hàng', 'Đang giao hàng', 'Hoàn thành', 'Hoàn hàng', 'Đã hủy'];
const isValidId = (value) => /^[1-9]\d*$/.test(String(value));
const normalizeStatus = (status) => String(status || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const statusKeys = {
	'cho xac nhan': 'pending',
	pending: 'pending',
	'da xac nhan': 'confirmed',
	'dang chuan bi hang': 'preparing',
	'dang xu ly': 'preparing',
	'dang dong goi': 'preparing',
	processing: 'preparing',
	'dang giao hang': 'shipping',
	'da giao hang': 'completed',
	'hoan thanh': 'completed',
	completed: 'completed',
	'hoan hang': 'returned',
	'da hoan hang': 'returned',
	returned: 'returned',
	return: 'returned',
	'da huy': 'cancelled',
	canceled: 'cancelled',
	cancelled: 'cancelled',
};
const getStatusKey = (status) => statusKeys[normalizeStatus(status)] || null;
const statusLabels = {
	pending: 'Chờ xác nhận',
	confirmed: 'Đã xác nhận',
	preparing: 'Đang chuẩn bị hàng',
	shipping: 'Đang giao hàng',
	completed: 'Hoàn thành',
	returned: 'Hoàn hàng',
	cancelled: 'Đã hủy',
};
const statusAliases = {
	pending: ['Chờ xác nhận', 'Pending'],
	confirmed: ['Đã xác nhận'],
	preparing: ['Đang chuẩn bị hàng', 'Đang xử lý', 'Đang đóng gói', 'Processing'],
	shipping: ['Đang giao hàng'],
	completed: ['Hoàn thành', 'Đã giao hàng', 'Completed'],
	returned: ['Hoàn hàng', 'Đã hoàn hàng', 'Returned', 'Return'],
	cancelled: ['Đã hủy', 'Đã huỷ', 'Canceled', 'Cancelled'],
};
const getAvailableStatuses = (status) => {
	const transitions = {
		pending: ['confirmed', 'cancelled'],
		confirmed: ['preparing', 'cancelled'],
		preparing: ['cancelled'],
		shipping: ['completed', 'cancelled'],
		completed: ['returned'],
		returned: [],
		cancelled: [],
	};
	const currentKey = getStatusKey(status);
	const nextKeys = currentKey ? transitions[currentKey] || [] : status ? [] : ['pending', 'cancelled'];
	return nextKeys.map((key) => statusLabels[key]);
};
const getEditLevel = (status) => {
	const statusKey = getStatusKey(status);
	if (statusKey === 'pending') return 'full';
	if (statusKey === 'preparing' || statusKey === 'confirmed') return 'limited';
	return 'locked';
};

const getOrderStatuses = async () => defaultStatuses;

const getOrders = async (req, res) => {
	const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
	const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
	const statusNames = status ? statusAliases[getStatusKey(status)] || [status] : [];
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
		AND (cardinality($2::text[]) = 0 OR current_status.name = ANY($2::text[]))`;

	try {
		const [orders, count, statuses] = await Promise.all([
			pool.query(
				`SELECT order_row.order_id, order_row.customername, order_row.phone, order_row.address,
					order_row.totalamount, order_row.quantity, order_row.createddate, order_row.ispaid,
					COALESCE(to_jsonb(order_row)->>'PaymentMethod', to_jsonb(order_row)->>'paymentmethod', to_jsonb(order_row)->>'payment_method') AS payment_method,
					current_status.name AS status_name,
					(SELECT COUNT(*)::integer FROM tbl_orderdetail detail WHERE detail.order_id = order_row.order_id) AS item_count
					${from}
					ORDER BY order_row.createddate DESC NULLS LAST, order_row.order_id DESC
					LIMIT $3 OFFSET $4`,
				[search, statusNames, limit, offset]
			),
			pool.query(`SELECT COUNT(*)::integer AS total ${from}`, [search, statusNames]),
			getOrderStatuses(),
		]);
		const normalizedOrders = orders.rows.map((order) => ({
			...order,
			status_name: statusLabels[getStatusKey(order.status_name)] || order.status_name,
		}));
		res.json({ orders: normalizedOrders, total: count.rows[0].total, page, limit, statuses });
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
				order_row.totalamount, order_row.quantity, order_row.createddate, order_row.ispaid,
				COALESCE(to_jsonb(order_row)->>'PaymentMethod', to_jsonb(order_row)->>'paymentmethod', to_jsonb(order_row)->>'payment_method') AS payment_method,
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

		const [details, history, products] = await Promise.all([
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
			getEditLevel(orderResult.rows[0].status_name) === 'full'
				? pool.query('SELECT product_id, name, price, pricesale FROM tbl_product ORDER BY name')
				: Promise.resolve({ rows: [] }),
		]);
		const normalizedOrder = {
			...orderResult.rows[0],
			status_name: statusLabels[getStatusKey(orderResult.rows[0].status_name)] || orderResult.rows[0].status_name,
		};
		res.json({
			order: normalizedOrder,
			details: details.rows,
			status_history: history.rows,
			products: products.rows,
			edit_level: getEditLevel(orderResult.rows[0].status_name),
			available_statuses: getAvailableStatuses(orderResult.rows[0].status_name),
		});
	} catch (error) {
		console.error(error.message);
		res.status(500).json({ message: 'Không thể tải thông tin đơn hàng' });
	}
};

const updateOrder = async (req, res) => {
	if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Mã đơn hàng không hợp lệ' });
	const { customername, phone, address, details } = req.body || {};
	if (typeof customername !== 'string' || !customername.trim()) return res.status(400).json({ message: 'Tên khách hàng không được để trống' });
	if (customername.trim().length > 200) return res.status(400).json({ message: 'Tên khách hàng không được vượt quá 200 ký tự' });
	if (typeof phone !== 'string' || !phone.trim() || phone.trim().length > 30) return res.status(400).json({ message: 'Số điện thoại không hợp lệ' });
	if (typeof address !== 'string' || !address.trim() || address.trim().length > 500) return res.status(400).json({ message: 'Địa chỉ giao hàng không hợp lệ' });
	if (details !== undefined && (!Array.isArray(details) || details.length === 0 || details.length > 100)) {
		return res.status(400).json({ message: 'Đơn hàng phải có từ 1 đến 100 sản phẩm' });
	}
	if (details?.some((item) => !item || typeof item !== 'object' || !isValidId(item.product_id) || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || Number(item.quantity) > 10000)) {
		return res.status(400).json({ message: 'Sản phẩm hoặc số lượng không hợp lệ' });
	}
	if (details && new Set(details.map((item) => String(item.product_id))).size !== details.length) {
		return res.status(400).json({ message: 'Không thể thêm trùng sản phẩm trong đơn hàng' });
	}

	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const order = await client.query('SELECT order_id FROM tbl_order WHERE order_id = $1 FOR UPDATE', [req.params.id]);
		if (!order.rows[0]) {
			await client.query('ROLLBACK');
			return res.status(404).json({ message: 'Không tìm thấy đơn hàng' });
		}
		const latestStatus = await client.query(
			'SELECT name FROM tbl_orderstatus WHERE order_id = $1 ORDER BY statusdate DESC, orderstatus_id DESC LIMIT 1',
			[req.params.id]
		);
		const editLevel = getEditLevel(latestStatus.rows[0]?.name);
		if (editLevel === 'locked') {
			await client.query('ROLLBACK');
			return res.status(409).json({ message: 'Không thể sửa đơn hàng ở trạng thái hiện tại' });
		}
		if (details !== undefined && editLevel !== 'full') {
			await client.query('ROLLBACK');
			return res.status(409).json({ message: 'Chỉ có thể sửa sản phẩm khi đơn hàng đang chờ xác nhận' });
		}

		await client.query(
			'UPDATE tbl_order SET customername = $1, phone = $2, address = $3 WHERE order_id = $4',
			[customername.trim(), phone.trim(), address.trim(), req.params.id]
		);
		if (details !== undefined) {
			const productIds = details.map((item) => Number(item.product_id));
			const [productResult, originalDetails] = await Promise.all([
				client.query('SELECT product_id, COALESCE(pricesale, price) AS unit_price FROM tbl_product WHERE product_id = ANY($1::integer[])', [productIds]),
				client.query('SELECT product_id, price FROM tbl_orderdetail WHERE order_id = $1', [req.params.id]),
			]);
			if (productResult.rows.length !== productIds.length) {
				await client.query('ROLLBACK');
				return res.status(400).json({ message: 'Một hoặc nhiều sản phẩm không còn tồn tại' });
			}
			const originalPrices = new Map(originalDetails.rows.map((detail) => [Number(detail.product_id), Number(detail.price)]));
			const productsById = new Map(productResult.rows.map((product) => [Number(product.product_id), originalPrices.get(Number(product.product_id)) ?? Number(product.unit_price)]));
			const quantity = details.reduce((sum, item) => sum + Number(item.quantity), 0);
			const totalAmount = details.reduce((sum, item) => sum + productsById.get(Number(item.product_id)) * Number(item.quantity), 0);
			await client.query('DELETE FROM tbl_orderdetail WHERE order_id = $1', [req.params.id]);
			for (const item of details) {
				await client.query(
					'INSERT INTO tbl_orderdetail (order_id, product_id, price, quantity) VALUES ($1, $2, $3, $4)',
					[req.params.id, item.product_id, productsById.get(Number(item.product_id)), item.quantity]
				);
			}
			await client.query('UPDATE tbl_order SET quantity = $1, totalamount = $2 WHERE order_id = $3', [quantity, totalAmount, req.params.id]);
		}
		await client.query('COMMIT');
		res.json({ message: 'Đã cập nhật đơn hàng' });
	} catch (error) {
		await client.query('ROLLBACK').catch(() => {});
		console.error(error.message);
		res.status(500).json({ message: 'Không thể cập nhật đơn hàng' });
	} finally {
		client.release();
	}
};

const updateOrderStatus = async (req, res) => {
	if (!isValidId(req.params.id)) return res.status(400).json({ message: 'Mã đơn hàng không hợp lệ' });
	const status = typeof req.body.status === 'string' ? req.body.status.trim() : '';
	const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
	if (!status) return res.status(400).json({ message: 'Vui lòng chọn trạng thái đơn hàng' });
	if (description.length > 500) return res.status(400).json({ message: 'Ghi chú không được vượt quá 500 ký tự' });
	if (getStatusKey(status) === 'shipping') {
		return res.status(409).json({ message: 'Hãy tạo phiếu xuất để chuyển đơn hàng sang trạng thái Đang giao hàng' });
	}

	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		const statuses = await getOrderStatuses();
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
		const availableStatuses = getAvailableStatuses(latestStatus.rows[0]?.name);
		if (!availableStatuses.includes(status)) {
			await client.query('ROLLBACK');
			return res.status(409).json({ message: latestStatus.rows[0] && getStatusKey(latestStatus.rows[0].name) === 'cancelled' ? 'Đơn hàng đã hủy, không thể thay đổi trạng thái' : 'Trạng thái mới không đúng thứ tự quy trình đơn hàng' });
		}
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

module.exports = { getOrders, getOrderById, updateOrder, updateOrderStatus };