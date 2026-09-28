const pool = require('../../db');

const transactionTypes = ['IMPORT', 'EXPORT'];
const transactionStatuses = ['PENDING', 'COMPLETED', 'CANCELLED'];

const parseNullableId = (value) => value === '' || value === null || value === undefined ? null : Number(value);

const parseTransaction = (body) => {
	const details = Array.isArray(body.details) ? body.details.map((detail) => {
		const quantity = Number(detail.quantity);
		const unitPrice = detail.unitprice === '' || detail.unitprice === null || detail.unitprice === undefined ? 0 : Number(detail.unitprice);
		return {
			productId: Number(detail.product_id),
			quantity,
			unitPrice,
			totalPrice: Number((quantity * unitPrice).toFixed(2)),
			batchNumber: typeof detail.batchnumber === 'string' && detail.batchnumber.trim() ? detail.batchnumber.trim() : null,
			expiryDate: typeof detail.expirydate === 'string' && detail.expirydate.trim() ? detail.expirydate.trim() : null,
		};
	}) : [];
	return {
		code: typeof body.transactioncode === 'string' ? body.transactioncode.trim() : '',
		type: typeof body.transactiontype === 'string' ? body.transactiontype.trim().toUpperCase() : '',
		reason: typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : null,
		providerId: parseNullableId(body.provider_id),
		accountId: parseNullableId(body.account_id),
		orderId: parseNullableId(body.order_id),
		note: typeof body.note === 'string' && body.note.trim() ? body.note.trim() : null,
		status: typeof body.status === 'string' && body.status.trim() ? body.status.trim().toUpperCase() : 'COMPLETED',
		createdAt: typeof body.createdat === 'string' && body.createdat.trim() ? body.createdat.trim() : null,
		details,
		totalAmount: Number(details.reduce((total, detail) => total + detail.totalPrice, 0).toFixed(2)),
	};
};

const validateTransaction = (transaction) => {
	if (!transaction.code) return 'Mã phiếu không được để trống';
	if (!transactionTypes.includes(transaction.type)) return 'Loại phiếu không hợp lệ';
	if (!transactionStatuses.includes(transaction.status)) return 'Trạng thái phiếu không hợp lệ';
	for (const [label, id] of [['Nhà cung cấp', transaction.providerId], ['Tài khoản', transaction.accountId], ['Đơn hàng', transaction.orderId]]) {
		if (id !== null && (!Number.isInteger(id) || id < 1)) return `${label} không hợp lệ`;
	}
	if (transaction.createdAt && Number.isNaN(Date.parse(transaction.createdAt))) return 'Ngày tạo không hợp lệ';
	if (transaction.details.length === 0) return 'Phiếu phải có ít nhất một sản phẩm';
	for (const detail of transaction.details) {
		if (!Number.isInteger(detail.productId) || detail.productId < 1) return 'Vui lòng chọn sản phẩm cho từng dòng';
		if (!Number.isInteger(detail.quantity) || detail.quantity < 1) return 'Số lượng mỗi sản phẩm phải là số nguyên lớn hơn 0';
		if (!Number.isFinite(detail.unitPrice) || detail.unitPrice < 0) return 'Đơn giá phải là số không âm';
		if (detail.expiryDate && Number.isNaN(Date.parse(detail.expiryDate))) return 'Ngày hết hạn không hợp lệ';
	}
	return null;
};

const getInventoryOptions = async (req, res) => {
	try {
		const [products, providers, accounts, orders] = await Promise.all([
			pool.query('SELECT product_id, name, quantity, price FROM tbl_product ORDER BY name'),
			pool.query('SELECT provider_id, providername FROM tbl_provider ORDER BY providername'),
			pool.query('SELECT account_id, username, fullname FROM tbl_account ORDER BY fullname NULLS LAST, username'),
			pool.query('SELECT order_id, customername, createddate FROM tbl_order ORDER BY createddate DESC NULLS LAST, order_id DESC'),
		]);
		res.json({ products: products.rows, providers: providers.rows, accounts: accounts.rows, orders: orders.rows });
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi tải dữ liệu phiếu kho' });
	}
};

const getInventoryTransactions = async (req, res) => {
	const type = typeof req.query.type === 'string' ? req.query.type.toUpperCase() : '';
	if (type && !transactionTypes.includes(type)) return res.status(400).json({ message: 'Bộ lọc loại phiếu không hợp lệ' });
	try {
		const result = await pool.query(
			`SELECT transaction.*, provider.providername, account.fullname AS account_fullname, account.username AS account_username, purchase.customername AS order_customername,
				(SELECT COUNT(*)::integer FROM tbl_inventorytransactiondetail detail WHERE detail.transaction_id = transaction.transaction_id) AS line_count,
				(SELECT string_agg(product.name, ', ' ORDER BY product.name) FROM tbl_inventorytransactiondetail detail JOIN tbl_product product ON product.product_id = detail.product_id WHERE detail.transaction_id = transaction.transaction_id) AS product_names
			FROM tbl_inventorytransaction transaction
			LEFT JOIN tbl_provider provider ON provider.provider_id = transaction.provider_id
			LEFT JOIN tbl_account account ON account.account_id = transaction.account_id
			LEFT JOIN tbl_order purchase ON purchase.order_id = transaction.order_id
			WHERE ($1 = '' OR transaction.transactiontype = $1)
			ORDER BY transaction.createdat DESC NULLS LAST, transaction.transaction_id DESC`,
			[type]
		);
		res.json(result.rows);
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy danh sách phiếu kho' });
	}
};

const getInventoryTransactionById = async (req, res) => {
	try {
		const [transaction, details] = await Promise.all([
			pool.query('SELECT * FROM tbl_inventorytransaction WHERE transaction_id = $1', [req.params.id]),
			pool.query(
				'SELECT detail.*, product.name AS product_name FROM tbl_inventorytransactiondetail detail LEFT JOIN tbl_product product ON product.product_id = detail.product_id WHERE detail.transaction_id = $1 ORDER BY detail.detail_id',
				[req.params.id]
			),
		]);
		if (transaction.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy phiếu kho' });
		res.json({ ...transaction.rows[0], details: details.rows });
	} catch (err) {
		console.error(err.message);
		res.status(500).json({ message: 'Lỗi Server khi lấy thông tin phiếu kho' });
	}
};

const getDetailsForTransaction = async (client, transactionId) => {
	const result = await client.query(
		'SELECT product_id, quantity FROM tbl_inventorytransactiondetail WHERE transaction_id = $1 ORDER BY product_id FOR UPDATE',
		[transactionId]
	);
	return result.rows.map((detail) => ({ productId: detail.product_id, quantity: detail.quantity }));
};

const addStockContribution = (deltas, type, status, details, multiplier) => {
	if (status !== 'COMPLETED') return;
	const direction = type === 'IMPORT' ? 1 : -1;
	for (const detail of details) {
		const productId = Number(detail.productId ?? detail.product_id);
		deltas.set(productId, (deltas.get(productId) || 0) + direction * Number(detail.quantity) * multiplier);
	}
};

const applyStockDeltas = async (client, deltas) => {
	const changes = [...deltas.entries()].filter(([, quantity]) => quantity !== 0).sort(([first], [second]) => first - second);
	if (changes.length === 0) return;
	const productIds = changes.map(([productId]) => productId);
	const result = await client.query(
		'SELECT product_id, quantity FROM tbl_product WHERE product_id = ANY($1::integer[]) ORDER BY product_id FOR UPDATE',
		[productIds]
	);
	if (result.rows.length !== productIds.length) {
		const error = new Error('Một hoặc nhiều sản phẩm không tồn tại');
		error.code = '23503';
		throw error;
	}
	for (const product of result.rows) {
		const nextQuantity = Number(product.quantity || 0) + deltas.get(product.product_id);
		if (nextQuantity < 0) {
			const error = new Error(`Không đủ tồn kho cho sản phẩm #${product.product_id}`);
			error.code = 'INSUFFICIENT_STOCK';
			throw error;
		}
		await client.query('UPDATE tbl_product SET quantity = $1 WHERE product_id = $2', [nextQuantity, product.product_id]);
	}
};

const insertTransactionDetails = async (client, transactionId, details) => {
	for (const detail of details) {
		await client.query(
			'INSERT INTO tbl_inventorytransactiondetail (transaction_id, product_id, quantity, unitprice, totalprice, batchnumber, expirydate) VALUES ($1, $2, $3, $4, $5, $6, $7)',
			[transactionId, detail.productId, detail.quantity, detail.unitPrice, detail.totalPrice, detail.batchNumber, detail.expiryDate]
		);
	}
};

const respondWithTransactionError = (res, err, action) => {
	if (err.code === '23503') return res.status(400).json({ message: err.message || 'Nhà cung cấp, tài khoản, đơn hàng hoặc sản phẩm không tồn tại' });
	if (err.code === '23505') return res.status(409).json({ message: 'Mã phiếu đã tồn tại' });
	if (err.code === 'INSUFFICIENT_STOCK') return res.status(409).json({ message: err.message });
	console.error(err.message);
	return res.status(500).json({ message: `Lỗi Server khi ${action} phiếu kho` });
};

const createInventoryTransaction = async (req, res) => {
	const transaction = parseTransaction(req.body);
	const validationError = validateTransaction(transaction);
	if (validationError) return res.status(400).json({ message: validationError });

	let client;
	try {
		client = await pool.connect();
		await client.query('BEGIN');
		const deltas = new Map();
		addStockContribution(deltas, transaction.type, transaction.status, transaction.details, 1);
		await applyStockDeltas(client, deltas);
		const result = await client.query(
			'INSERT INTO tbl_inventorytransaction (transactioncode, transactiontype, reason, provider_id, account_id, order_id, totalamount, note, status, createdat) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamp, CURRENT_TIMESTAMP)) RETURNING *',
			[transaction.code, transaction.type, transaction.reason, transaction.providerId, transaction.accountId, transaction.orderId, transaction.totalAmount, transaction.note, transaction.status, transaction.createdAt]
		);
		const created = result.rows[0];
		await insertTransactionDetails(client, created.transaction_id, transaction.details);
		await client.query('COMMIT');
		res.status(201).json({ ...created, details: transaction.details });
	} catch (err) {
		if (client) await client.query('ROLLBACK');
		respondWithTransactionError(res, err, 'thêm');
	} finally {
		if (client) client.release();
	}
};

const updateInventoryTransaction = async (req, res) => {
	const transaction = parseTransaction(req.body);
	const validationError = validateTransaction(transaction);
	if (validationError) return res.status(400).json({ message: validationError });

	let client;
	try {
		client = await pool.connect();
		await client.query('BEGIN');
		const currentResult = await client.query('SELECT * FROM tbl_inventorytransaction WHERE transaction_id = $1 FOR UPDATE', [req.params.id]);
		if (currentResult.rows.length === 0) {
			await client.query('ROLLBACK');
			return res.status(404).json({ message: 'Không tìm thấy phiếu kho' });
		}
		const current = currentResult.rows[0];
		const currentDetails = await getDetailsForTransaction(client, current.transaction_id);
		const deltas = new Map();
		addStockContribution(deltas, current.transactiontype, current.status, currentDetails, -1);
		addStockContribution(deltas, transaction.type, transaction.status, transaction.details, 1);
		await applyStockDeltas(client, deltas);
		const result = await client.query(
			'UPDATE tbl_inventorytransaction SET transactioncode = $1, transactiontype = $2, reason = $3, provider_id = $4, account_id = $5, order_id = $6, totalamount = $7, note = $8, status = $9, createdat = $10::timestamp WHERE transaction_id = $11 RETURNING *',
			[transaction.code, transaction.type, transaction.reason, transaction.providerId, transaction.accountId, transaction.orderId, transaction.totalAmount, transaction.note, transaction.status, transaction.createdAt, req.params.id]
		);
		await client.query('DELETE FROM tbl_inventorytransactiondetail WHERE transaction_id = $1', [req.params.id]);
		await insertTransactionDetails(client, req.params.id, transaction.details);
		await client.query('COMMIT');
		res.json({ ...result.rows[0], details: transaction.details });
	} catch (err) {
		if (client) await client.query('ROLLBACK');
		respondWithTransactionError(res, err, 'cập nhật');
	} finally {
		if (client) client.release();
	}
};

const deleteInventoryTransaction = async (req, res) => {
	let client;
	try {
		client = await pool.connect();
		await client.query('BEGIN');
		const currentResult = await client.query('SELECT * FROM tbl_inventorytransaction WHERE transaction_id = $1 FOR UPDATE', [req.params.id]);
		if (currentResult.rows.length === 0) {
			await client.query('ROLLBACK');
			return res.status(404).json({ message: 'Không tìm thấy phiếu kho' });
		}
		const current = currentResult.rows[0];
		const details = await getDetailsForTransaction(client, current.transaction_id);
		const deltas = new Map();
		addStockContribution(deltas, current.transactiontype, current.status, details, -1);
		await applyStockDeltas(client, deltas);
		await client.query('DELETE FROM tbl_inventorytransactiondetail WHERE transaction_id = $1', [req.params.id]);
		await client.query('DELETE FROM tbl_inventorytransaction WHERE transaction_id = $1', [req.params.id]);
		await client.query('COMMIT');
		res.json({ message: 'Xóa phiếu kho thành công' });
	} catch (err) {
		if (client) await client.query('ROLLBACK');
		respondWithTransactionError(res, err, 'xóa');
	} finally {
		if (client) client.release();
	}
};

module.exports = {
	getInventoryOptions,
	getInventoryTransactions,
	getInventoryTransactionById,
	createInventoryTransaction,
	updateInventoryTransaction,
	deleteInventoryTransaction,
};
