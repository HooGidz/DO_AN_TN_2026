const pool = require('../../db');

const emptyDashboard = (dateFrom, dateTo) => ({
	date_from: dateFrom,
	date_to: dateTo,
	revenue: 0,
	new_order_count: 0,
	new_customers: 0,
	low_stock_count: 0,
	total_inventory_value: 0,
	revenue_by_day: [],
	category_stats: [],
	stagnant_products: [],
	top_products: [],
	latest_orders: [],
	top_customers: [],
	inventory_stats: { out_of_stock: 0, low_stock: 0, in_stock: 0 },
});

const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00`));

const getDashboard = async (req, res) => {
	const today = new Date().toISOString().slice(0, 10);
	const firstDay = `${today.slice(0, 8)}01`;
	const dateFrom = req.query.date_from || firstDay;
	const dateTo = req.query.date_to || today;
	if (!isDate(dateFrom) || !isDate(dateTo) || dateFrom > dateTo) {
		return res.status(400).json({ message: 'Khoảng thời gian không hợp lệ' });
	}

	try {
		// The shop database has evolved over time, so detect the order total/status
		// columns instead of returning mock data when an older schema is in use.
		const columnsResult = await pool.query(
			"SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'tbl_order'"
		);
		const orderColumns = new Set(columnsResult.rows.map((row) => row.column_name));
		const totalColumn = ['totalamount', 'totalprice', 'total', 'grandtotal'].find((column) => orderColumns.has(column));
		const statusColumn = ['status_name', 'orderstatus', 'status'].find((column) => orderColumns.has(column));
		const customerColumn = orderColumns.has('customername') ? 'customername' : "'Khách hàng'";
		const phoneColumn = orderColumns.has('phone') ? 'phone' : 'NULL::text';
		const amount = totalColumn ? `COALESCE(order_row.${totalColumn}, 0)::numeric` : '0::numeric';
		const status = statusColumn
			? `COALESCE(current_status.name, order_row.${statusColumn}::text, 'Chưa cập nhật')`
			: `COALESCE(current_status.name, 'Chưa cập nhật')`;

		const [summary, revenueByDay, categoryStats, inventoryStats, inventoryValue, stagnantProducts, topProducts, latestOrders, topCustomers] = await Promise.all([
			pool.query(
				`SELECT COALESCE(SUM(${amount}), 0) AS revenue, COUNT(*)::integer AS new_order_count,
					COUNT(DISTINCT NULLIF(${customerColumn}::text, ''))::integer AS new_customers
				 FROM tbl_order order_row
				 WHERE order_row.createddate >= $1::date AND order_row.createddate < ($2::date + INTERVAL '1 day')`,
				[dateFrom, dateTo]
			),
			pool.query(
				`SELECT day::date AS date, COALESCE(SUM(${amount}), 0) AS revenue
				 FROM generate_series($1::date, $2::date, INTERVAL '1 day') AS day
				 LEFT JOIN tbl_order order_row ON order_row.createddate >= day AND order_row.createddate < day + INTERVAL '1 day'
				 GROUP BY day ORDER BY day`,
				[dateFrom, dateTo]
			),
			pool.query(
				`SELECT COALESCE(category.categoryname, 'Chưa phân loại') AS name, COUNT(DISTINCT product.product_id)::integer AS quantity
				 FROM tbl_product product
				 LEFT JOIN tbl_product_category_mapping mapping ON mapping.product_id = product.product_id
				 LEFT JOIN tbl_productcategory category ON category.category_id = mapping.category_id
				 GROUP BY category.category_id, category.categoryname ORDER BY quantity DESC, name`
			),
			pool.query("SELECT COUNT(*) FILTER (WHERE COALESCE(quantity, 0) = 0)::integer AS out_of_stock, COUNT(*) FILTER (WHERE quantity > 0 AND quantity <= 10)::integer AS low_stock, COUNT(*) FILTER (WHERE quantity > 10)::integer AS in_stock, COUNT(*) FILTER (WHERE quantity > 0 AND quantity <= 10)::integer AS low_stock_count FROM tbl_product"),
			pool.query('SELECT COALESCE(SUM(COALESCE(quantity, 0) * COALESCE(pricesale, price, 0)), 0) AS total FROM tbl_product'),
			pool.query('SELECT product_id AS id, name, quantity, COALESCE(pricesale, price, 0) AS price FROM tbl_product ORDER BY quantity DESC, product_id DESC LIMIT 5'),
			pool.query(
				`SELECT product.product_id AS id, product.name, COALESCE(SUM(detail.quantity), 0)::integer AS total_sold,
					COALESCE(SUM(detail.quantity * COALESCE(detail.unitprice, product.pricesale, product.price, 0)), 0) AS total_revenue
				 FROM tbl_inventorytransactiondetail detail
				 JOIN tbl_inventorytransaction transaction ON transaction.transaction_id = detail.transaction_id
				 JOIN tbl_product product ON product.product_id = detail.product_id
				 WHERE transaction.transactiontype = 'EXPORT' AND transaction.status = 'COMPLETED'
					AND transaction.createdat >= $1::date AND transaction.createdat < ($2::date + INTERVAL '1 day')
				 GROUP BY product.product_id, product.name ORDER BY total_sold DESC, total_revenue DESC LIMIT 5`,
				[dateFrom, dateTo]
			),
			pool.query(
				`SELECT order_row.order_id, ${customerColumn}::text AS customername, order_row.createddate, ${status} AS status_name
				 FROM tbl_order order_row
				 LEFT JOIN LATERAL (
					SELECT status.name
					FROM tbl_orderstatus status
					WHERE status.order_id = order_row.order_id
					ORDER BY status.statusdate DESC NULLS LAST, status.orderstatus_id DESC
					LIMIT 1
				 ) current_status ON true
				 ORDER BY order_row.createddate DESC NULLS LAST, order_row.order_id DESC LIMIT 5`
			),
			pool.query(
				`SELECT ${customerColumn}::text AS fullname, ${phoneColumn}::text AS phone, COUNT(*)::integer AS order_count, COALESCE(SUM(${amount}), 0) AS total_spend
				 FROM tbl_order order_row WHERE order_row.createddate >= $1::date AND order_row.createddate < ($2::date + INTERVAL '1 day')
				 GROUP BY ${customerColumn}, ${phoneColumn} ORDER BY total_spend DESC, order_count DESC LIMIT 5`,
				[dateFrom, dateTo]
			),
		]);

		const data = emptyDashboard(dateFrom, dateTo);
		Object.assign(data, summary.rows[0], {
			revenue_by_day: revenueByDay.rows,
			category_stats: categoryStats.rows,
			inventory_stats: inventoryStats.rows[0],
			low_stock_count: inventoryStats.rows[0].low_stock_count,
			total_inventory_value: inventoryValue.rows[0].total,
			stagnant_products: stagnantProducts.rows,
			top_products: topProducts.rows,
			latest_orders: latestOrders.rows,
			top_customers: topCustomers.rows,
		});
		res.json(data);
	} catch (error) {
		console.error(error.message);
		res.status(500).json({ message: 'Không thể tải dữ liệu dashboard' });
	}
};

module.exports = { getDashboard };
