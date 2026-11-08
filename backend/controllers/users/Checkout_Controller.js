const pool = require('../../db');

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
      district_name,
      province_name,
      is_default
    } = req.body;

    if (!recipient_name || !phone_number || !detailed_address || !ward_name || !district_name || !province_name) {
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

module.exports = {
  getUserAddresses,
  addAccountAddress
};
