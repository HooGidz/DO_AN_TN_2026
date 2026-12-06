const pool = require('../../db');

const BOOKING_TIME_SLOTS = [
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
  '17:00',
];

const isValidIsoDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const getTodayIsoDate = () => {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${today.getFullYear()}-${month}-${day}`;
};

const ensureTable = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tbl_appointment (
        appointment_id SERIAL PRIMARY KEY,
        account_id INT REFERENCES tbl_account(account_id) ON DELETE SET NULL,
        service_id INT REFERENCES tbl_clinicservice(service_id) ON DELETE CASCADE NOT NULL,
        customer_name VARCHAR(150) NOT NULL,
        customer_phone VARCHAR(15) NOT NULL,
        customer_email VARCHAR(150),
        appointment_date DATE NOT NULL,
        appointment_time TIME NOT NULL,
        note TEXT,
        total_price NUMERIC(12,2) DEFAULT 0,
        status VARCHAR(30) DEFAULT 'PENDING',
        createddate TIMESTAMP DEFAULT NOW(),
        modifieddate TIMESTAMP
      );
    `);
  } catch (err) {
    console.error('Error ensuring tbl_appointment:', err.message);
  }
};
ensureTable();

const getAppointments = async (req, res) => {
  try {
    await ensureTable();
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 15));
    const offset = (page - 1) * limit;

    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const dateFrom = typeof req.query.date_from === 'string' ? req.query.date_from.trim() : '';
    const dateTo = typeof req.query.date_to === 'string' ? req.query.date_to.trim() : '';

    const conditions = [];
    const values = [];

    if (status && status !== 'ALL') {
      values.push(status);
      conditions.push(`app.status = $${values.length}`);
    }
    if (search) {
      values.push(`%${search}%`);
      const idx = values.length;
      conditions.push(`(app.customer_name ILIKE $${idx} OR app.customer_phone ILIKE $${idx} OR COALESCE(service.servicename, '') ILIKE $${idx})`);
    }
    if (dateFrom) {
      values.push(dateFrom);
      conditions.push(`app.appointment_date >= $${values.length}::date`);
    }
    if (dateTo) {
      values.push(dateTo);
      conditions.push(`app.appointment_date <= $${values.length}::date`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countRes, dataRes, servicesRes] = await Promise.all([
      pool.query(`SELECT COUNT(*)::integer AS total FROM tbl_appointment app LEFT JOIN tbl_clinicservice service ON service.service_id = app.service_id ${where}`, values),
      pool.query(`SELECT app.*, service.servicename AS service_name, service.duration AS service_duration FROM tbl_appointment app LEFT JOIN tbl_clinicservice service ON service.service_id = app.service_id ${where} ORDER BY app.appointment_date DESC, app.appointment_time DESC, app.appointment_id DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, [...values, limit, offset]),
      pool.query('SELECT service_id, servicename, price, duration FROM tbl_clinicservice WHERE isactive = TRUE ORDER BY servicename ASC'),
    ]);

    const total = countRes.rows[0]?.total || 0;
    res.json({ success: true, data: dataRes.rows, pagination: { page, limit, total }, services: servicesRes.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Lỗi server khi lấy lịch hẹn' });
  }
};

const getAppointmentById = async (req, res) => {
  try {
    await ensureTable();
    const result = await pool.query(`
      SELECT app.*, service.servicename AS service_name, service.duration AS service_duration, service.price AS service_default_price,
             account.username AS account_username, account.fullname AS account_fullname, account.email AS account_email, account.phone AS account_phone
      FROM tbl_appointment app
      LEFT JOIN tbl_clinicservice service ON service.service_id = app.service_id
      LEFT JOIN tbl_account account ON account.account_id = app.account_id
      WHERE app.appointment_id = $1
    `, [req.params.id]);

    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Không tìm thấy lịch hẹn' });
    const services = await pool.query('SELECT service_id, servicename, price, duration FROM tbl_clinicservice WHERE isactive = TRUE ORDER BY servicename ASC');
    res.json({ success: true, data: result.rows[0], services: services.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Lỗi server khi lấy chi tiết lịch hẹn' });
  }
};

const createAppointment = async (req, res) => {
  let client;
  let transactionStarted = false;
  try {
    await ensureTable();
    const { account_id, service_id, customer_name, customer_phone, customer_email, appointment_date, appointment_time, note, total_price, status } = req.body || {};

    if (!customer_name?.trim() || !customer_phone?.trim() || !service_id || !appointment_date || !appointment_time) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền đầy đủ thông tin bắt buộc' });
    }

    const appointmentTime = String(appointment_time).slice(0, 5);
    if (req.user) {
      if (!isValidIsoDate(appointment_date) || appointment_date < getTodayIsoDate()) {
        return res.status(400).json({ success: false, message: 'Không thể đặt lịch vào ngày trong quá khứ hoặc ngày không hợp lệ' });
      }
      if (
        !/^\d{2}:\d{2}$/.test(String(appointment_time)) ||
        !BOOKING_TIME_SLOTS.includes(appointmentTime)
      ) {
        return res.status(400).json({ success: false, message: 'Khung giờ hẹn không hợp lệ' });
      }
    }

    const appointmentAccountId = req.user?.account_id ?? account_id;
    const validStatus = req.user
      ? 'PENDING'
      : ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'].includes(status)
        ? status
        : 'PENDING';

    client = await pool.connect();
    await client.query('BEGIN');
    transactionStarted = true;

    if (['PENDING', 'CONFIRMED'].includes(validStatus)) {
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
        [appointment_date, appointmentTime],
      );
      const existingAppointment = await client.query(
        `SELECT appointment_id
         FROM tbl_appointment
         WHERE appointment_date = $1::date
          AND TO_CHAR(appointment_time, 'HH24:MI') = $2
           AND UPPER(status) IN ('PENDING', 'CONFIRMED')
         LIMIT 1`,
        [appointment_date, appointmentTime],
      );
      if (existingAppointment.rows.length) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return res.status(409).json({
          success: false,
          message: 'Khung giờ này đã kín, vui lòng chọn giờ khác',
        });
      }
    }

    let finalPrice = total_price ? Number(total_price) : 0;
    if (finalPrice <= 0) {
      const svc = await client.query('SELECT price FROM tbl_clinicservice WHERE service_id = $1', [service_id]);
      if (svc.rows.length) finalPrice = Number(svc.rows[0].price || 0);
    }

    const insertRes = await client.query(`
      INSERT INTO tbl_appointment (account_id, service_id, customer_name, customer_phone, customer_email, appointment_date, appointment_time, note, total_price, status, createddate)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW()) RETURNING *
    `, [appointmentAccountId ? Number(appointmentAccountId) : null, Number(service_id), customer_name.trim(), customer_phone.trim(), customer_email?.trim() || null, appointment_date, appointmentTime, note?.trim() || null, finalPrice, validStatus]);

    await client.query('COMMIT');
    transactionStarted = false;
    res.status(201).json({ success: true, message: 'Tạo lịch hẹn thành công', data: insertRes.rows[0] });
  } catch (err) {
    if (client && transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Appointment rollback error:', rollbackError);
      }
    }
    console.error(err);
    res.status(500).json({ success: false, message: 'Lỗi server khi tạo lịch hẹn' });
  } finally {
    client?.release();
  }
};

const getAppointmentAvailability = async (req, res) => {
  try {
    const { date } = req.query;
    if (!isValidIsoDate(date)) {
      return res.status(400).json({ success: false, message: 'Ngày hẹn không hợp lệ' });
    }
    if (date < getTodayIsoDate()) {
      return res.status(400).json({ success: false, message: 'Không thể chọn ngày trong quá khứ' });
    }

    await ensureTable();
    const result = await pool.query(
      `SELECT DISTINCT TO_CHAR(appointment_time, 'HH24:MI') AS time
       FROM tbl_appointment
       WHERE appointment_date = $1::date
         AND UPPER(status) IN ('PENDING', 'CONFIRMED')`,
      [date],
    );
    res.json({
      success: true,
      unavailableTimes: result.rows.map((row) => row.time),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Không thể tải tình trạng khung giờ' });
  }
};

const getUserAppointments = async (req, res) => {
  try {
    await ensureTable();
    const result = await pool.query(
      `SELECT app.appointment_id, app.service_id,
              service.servicename AS service_name,
              app.customer_name, app.customer_phone, app.customer_email,
              TO_CHAR(app.appointment_date, 'YYYY-MM-DD') AS appointment_date,
              TO_CHAR(app.appointment_time, 'HH24:MI') AS appointment_time,
              app.note, app.total_price, app.status, app.createddate,
              (UPPER(app.status) IN ('PENDING', 'CONFIRMED')
                AND (app.appointment_date > CURRENT_DATE
                  OR (app.appointment_date = CURRENT_DATE AND app.appointment_time > LOCALTIME))
              ) AS can_cancel
       FROM tbl_appointment app
       LEFT JOIN tbl_clinicservice service ON service.service_id = app.service_id
       WHERE app.account_id = $1
       ORDER BY
         CASE WHEN app.appointment_date >= CURRENT_DATE THEN 0 ELSE 1 END,
         CASE WHEN app.appointment_date >= CURRENT_DATE THEN app.appointment_date END ASC,
         CASE WHEN app.appointment_date < CURRENT_DATE THEN app.appointment_date END DESC,
         app.appointment_time ASC`,
      [req.user.account_id],
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Không thể tải lịch hẹn cá nhân' });
  }
};

const cancelUserAppointment = async (req, res) => {
  try {
    const appointmentId = Number(req.params.id);
    if (!/^\d+$/.test(req.params.id) || !Number.isSafeInteger(appointmentId) || appointmentId < 1) {
      return res.status(400).json({ success: false, message: 'Mã lịch hẹn không hợp lệ' });
    }

    await ensureTable();
    const result = await pool.query(
      `UPDATE tbl_appointment
       SET status = 'CANCELLED', modifieddate = NOW()
       WHERE appointment_id = $1
         AND account_id = $2
         AND UPPER(status) IN ('PENDING', 'CONFIRMED')
         AND (appointment_date > CURRENT_DATE
           OR (appointment_date = CURRENT_DATE AND appointment_time > LOCALTIME))
       RETURNING appointment_id, status`,
      [appointmentId, req.user.account_id],
    );
    if (!result.rows.length) {
      return res.status(409).json({
        success: false,
        message: 'Lịch hẹn không tồn tại hoặc không thể hủy',
      });
    }
    res.json({ success: true, message: 'Đã hủy lịch hẹn', data: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Không thể hủy lịch hẹn' });
  }
};

const updateAppointmentStatus = async (req, res) => {
  try {
    await ensureTable();
    const { status, note } = req.body || {};
    if (!['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Trạng thái không hợp lệ' });
    }

    const check = await pool.query('SELECT appointment_id FROM tbl_appointment WHERE appointment_id = $1', [req.params.id]);
    if (!check.rows.length) return res.status(404).json({ success: false, message: 'Không tìm thấy lịch hẹn' });

    const query = note !== undefined
      ? 'UPDATE tbl_appointment SET status = $1, note = $2, modifieddate = NOW() WHERE appointment_id = $3 RETURNING *'
      : 'UPDATE tbl_appointment SET status = $1, modifieddate = NOW() WHERE appointment_id = $2 RETURNING *';
    const params = note !== undefined ? [status, note?.trim() || null, req.params.id] : [status, req.params.id];

    const result = await pool.query(query, params);
    res.json({ success: true, message: 'Cập nhật trạng thái thành công', data: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Lỗi server khi cập nhật trạng thái' });
  }
};

const updateAppointment = async (req, res) => {
  try {
    await ensureTable();
    const { service_id, customer_name, customer_phone, customer_email, appointment_date, appointment_time, note, total_price, status } = req.body || {};

    if (!customer_name?.trim() || !customer_phone?.trim() || !service_id || !appointment_date || !appointment_time) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền đầy đủ thông tin bắt buộc' });
    }

    const check = await pool.query('SELECT appointment_id FROM tbl_appointment WHERE appointment_id = $1', [req.params.id]);
    if (!check.rows.length) return res.status(404).json({ success: false, message: 'Không tìm thấy lịch hẹn' });

    let finalPrice = total_price !== undefined ? Number(total_price) : 0;
    if (finalPrice <= 0) {
      const svc = await pool.query('SELECT price FROM tbl_clinicservice WHERE service_id = $1', [service_id]);
      if (svc.rows.length) finalPrice = Number(svc.rows[0].price || 0);
    }

    const validStatus = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'].includes(status) ? status : 'PENDING';

    const updateRes = await pool.query(`
      UPDATE tbl_appointment 
      SET service_id = $1, customer_name = $2, customer_phone = $3, customer_email = $4, 
          appointment_date = $5, appointment_time = $6, note = $7, total_price = $8, status = $9, modifieddate = NOW()
      WHERE appointment_id = $10
      RETURNING *
    `, [Number(service_id), customer_name.trim(), customer_phone.trim(), customer_email?.trim() || null, appointment_date, appointment_time, note?.trim() || null, finalPrice, validStatus, req.params.id]);

    res.json({ success: true, message: 'Cập nhật lịch hẹn thành công', data: updateRes.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Lỗi server khi cập nhật lịch hẹn' });
  }
};

const deleteAppointment = async (req, res) => {
  try {
    await ensureTable();
    const check = await pool.query('SELECT appointment_id FROM tbl_appointment WHERE appointment_id = $1', [req.params.id]);
    if (!check.rows.length) return res.status(404).json({ success: false, message: 'Không tìm thấy lịch hẹn' });

    await pool.query('DELETE FROM tbl_appointment WHERE appointment_id = $1', [req.params.id]);
    res.json({ success: true, message: 'Xóa lịch hẹn thành công' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Lỗi server khi xóa lịch hẹn' });
  }
};

module.exports = {
  getAppointments,
  getAppointmentById,
  createAppointment,
  getAppointmentAvailability,
  getUserAppointments,
  cancelUserAppointment,
  updateAppointmentStatus,
  updateAppointment,
  deleteAppointment,
};

