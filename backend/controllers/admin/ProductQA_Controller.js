const pool = require('../../db');

const qaSelect = `
  SELECT qa.*,
    qa.createdat AS createddate,
    (qa.answer IS NOT NULL AND BTRIM(qa.answer) <> '') AS isapproved,
    product.name AS product_name,
    service.servicename AS service_name,
    COALESCE(product.name, service.servicename) AS item_name,
    CASE 
      WHEN qa.product_id IS NOT NULL THEN 'product'
      WHEN qa.service_id IS NOT NULL THEN 'service'
      ELSE 'product'
    END AS target_type,
    account.fullname AS account_fullname,
    account.username AS account_username,
    account.email AS account_email
  FROM tbl_productqa qa
  LEFT JOIN tbl_product product ON product.product_id = qa.product_id
  LEFT JOIN tbl_clinicservice service ON service.service_id = qa.service_id
  LEFT JOIN tbl_account account ON account.account_id = qa.account_id
`;

const parseId = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : NaN;
};

const parseBoolean = (value, defaultValue = true) => {
  if (value === undefined) return defaultValue;
  return value === true || ['1', 'true', 'yes'].includes(String(value).toLowerCase());
};

const parseQa = (body) => ({
  productId: parseId(body.product_id),
  serviceId: parseId(body.service_id),
  accountId: parseId(body.account_id),
  question: typeof body.question === 'string' ? body.question.trim() : '',
  answer: typeof body.answer === 'string' ? body.answer.trim() : null,
  isActive: parseBoolean(body.isactive, true),
});

const validateQa = (qa) => {
  if ((!Number.isInteger(qa.productId) || qa.productId < 1) && (!Number.isInteger(qa.serviceId) || qa.serviceId < 1)) return 'Vui lòng chọn sản phẩm hoặc dịch vụ hợp lệ';
  if (!Number.isInteger(qa.accountId) || qa.accountId < 1) return 'Vui lòng chọn tài khoản người hỏi';
  if (!qa.question) return 'Nội dung câu hỏi không được để trống';
  return null;
};

const getProductQaOptions = async (req, res) => {
  try {
    const [products, services, accounts] = await Promise.all([
      pool.query('SELECT product_id, name FROM tbl_product ORDER BY name'),
      pool.query('SELECT service_id, servicename FROM tbl_clinicservice ORDER BY servicename'),
      pool.query('SELECT account_id, username, fullname, email FROM tbl_account ORDER BY fullname NULLS LAST, username'),
    ]);
    res.json({ products: products.rows, services: services.rows, accounts: accounts.rows });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi lấy dữ liệu lựa chọn hỏi đáp' });
  }
};

const getProductQas = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const values = [];
    const conditions = [];
    const addValue = (value) => {
      values.push(value);
      return `$${values.length}`;
    };

    if (req.query.type === 'product') {
      conditions.push('qa.product_id IS NOT NULL');
    } else if (req.query.type === 'service') {
      conditions.push('qa.service_id IS NOT NULL');
    }

    if (req.query.search) {
      const search = addValue(`%${String(req.query.search).trim()}%`);
      conditions.push(`(product.name ILIKE ${search} OR COALESCE(service.servicename, '') ILIKE ${search} OR qa.question ILIKE ${search} OR COALESCE(qa.answer, '') ILIKE ${search} OR COALESCE(account.fullname, '') ILIKE ${search} OR COALESCE(account.username, '') ILIKE ${search})`);
    }
    if (req.query.isapproved !== undefined && req.query.isapproved !== '') {
      conditions.push(`(qa.answer IS NOT NULL AND BTRIM(qa.answer) <> '') = ${addValue(parseBoolean(req.query.isapproved, false))}`);
    }
    if (req.query.isactive !== undefined && req.query.isactive !== '') {
      conditions.push(`qa.isactive = ${addValue(parseBoolean(req.query.isactive, false))}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM tbl_productqa qa
       LEFT JOIN tbl_product product ON product.product_id = qa.product_id
       LEFT JOIN tbl_clinicservice service ON service.service_id = qa.service_id
       LEFT JOIN tbl_account account ON account.account_id = qa.account_id ${where}`,
      values,
    );
    const offset = (page - 1) * limit;
    const result = await pool.query(
      `${qaSelect} ${where} ORDER BY qa.createdat DESC NULLS LAST, qa.qa_id DESC LIMIT ${limit} OFFSET ${offset}`,
      values,
    );
    res.json({
      data: result.rows,
      pagination: { page, limit, total: Number(countResult.rows[0].count) },
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi lấy danh sách hỏi đáp' });
  }
};

const getProductQaById = async (req, res) => {
  try {
    const result = await pool.query(`${qaSelect} WHERE qa.qa_id = $1`, [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ message: 'Không tìm thấy câu hỏi/đáp' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi lấy thông tin hỏi đáp' });
  }
};

const createProductQa = async (req, res) => {
  const qa = parseQa({
    ...req.body,
    account_id: req.user?.account_id ?? req.body.account_id,
  });
  const validationError = validateQa(qa);
  if (validationError) return res.status(400).json({ message: validationError });
  try {
    const result = await pool.query(
      `INSERT INTO tbl_productqa
        (product_id, service_id, account_id, question, answer, isactive, createdat)
       VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP) RETURNING qa_id`,
      [qa.productId, qa.serviceId, qa.accountId, qa.question, qa.answer || null, qa.isActive],
    );
    const created = await pool.query(`${qaSelect} WHERE qa.qa_id = $1`, [result.rows[0].qa_id]);
    res.status(201).json(created.rows[0]);
  } catch (err) {
    console.error(err.message);
    if (err.code === '23503') return res.status(400).json({ message: 'Sản phẩm, dịch vụ hoặc tài khoản không tồn tại' });
    res.status(500).json({ message: 'Lỗi Server khi thêm câu hỏi' });
  }
};

const replyProductQa = async (req, res) => {
  const answer = typeof req.body.answer === 'string' ? req.body.answer.trim() : '';
  if (!answer) return res.status(400).json({ message: 'Nội dung phản hồi không được để trống' });
  try {
    const result = await pool.query(
      `UPDATE tbl_productqa
       SET answer = $1, answeredat = CURRENT_TIMESTAMP, isactive = $2
       WHERE qa_id = $3 RETURNING qa_id`,
      [answer, parseBoolean(req.body.isactive, true), req.params.id],
    );
    if (!result.rows.length) return res.status(404).json({ message: 'Không tìm thấy câu hỏi/đáp' });
    const updated = await pool.query(`${qaSelect} WHERE qa.qa_id = $1`, [req.params.id]);
    res.json(updated.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi gửi phản hồi' });
  }
};

const updateProductQa = async (req, res) => {
  const qa = parseQa(req.body);
  const validationError = validateQa(qa);
  if (validationError) return res.status(400).json({ message: validationError });
  try {
    const result = await pool.query(
      `UPDATE tbl_productqa SET product_id = $1, service_id = $2, account_id = $3,
        question = $4, answer = $5, isactive = $6,
        answeredat = CASE WHEN $5 IS NULL OR BTRIM($5) = '' THEN NULL ELSE CURRENT_TIMESTAMP END
       WHERE qa_id = $7 RETURNING qa_id`,
      [qa.productId, qa.serviceId, qa.accountId, qa.question, qa.answer || null, qa.isActive, req.params.id],
    );
    if (!result.rows.length) return res.status(404).json({ message: 'Không tìm thấy câu hỏi/đáp' });
    const updated = await pool.query(`${qaSelect} WHERE qa.qa_id = $1`, [req.params.id]);
    res.json(updated.rows[0]);
  } catch (err) {
    console.error(err.message);
    if (err.code === '23503') return res.status(400).json({ message: 'Sản phẩm, dịch vụ hoặc tài khoản không tồn tại' });
    res.status(500).json({ message: 'Lỗi Server khi cập nhật câu hỏi/đáp' });
  }
};

const deleteProductQa = async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM tbl_productqa WHERE qa_id = $1 RETURNING qa_id', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ message: 'Không tìm thấy câu hỏi/đáp' });
    res.json({ message: 'Xóa câu hỏi/đáp thành công' });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi xóa câu hỏi/đáp' });
  }
};

const setProductQaVisibility = async (req, res) => {
  const qaId = parseId(req.params.id);
  if (!Number.isInteger(qaId) || !req.body || typeof req.body.isactive !== 'boolean') {
    return res.status(400).json({ message: 'Dữ liệu trạng thái hỏi đáp không hợp lệ' });
  }

  try {
    const result = await pool.query(
      'UPDATE tbl_productqa SET isactive = $1 WHERE qa_id = $2 RETURNING qa_id',
      [req.body.isactive, qaId],
    );
    if (!result.rows.length) return res.status(404).json({ message: 'Không tìm thấy câu hỏi/đáp' });
    const updated = await pool.query(`${qaSelect} WHERE qa.qa_id = $1`, [qaId]);
    res.json(updated.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi cập nhật trạng thái hỏi đáp' });
  }
};

const getMyProductQas = async (req, res) => {
  try {
    const accountId = req.user.account_id;
    const result = await pool.query(`${qaSelect} WHERE qa.account_id = $1 ORDER BY qa.createdat DESC`, [accountId]);
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi lấy danh sách câu hỏi của bạn' });
  }
};


module.exports = {
  getProductQaOptions,
  getProductQas,
  getProductQaById,
  createProductQa,
  replyProductQa,
  updateProductQa,
  deleteProductQa,
  setProductQaVisibility,
  getMyProductQas,
};
