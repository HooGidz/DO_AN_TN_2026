const pool = require('../../db');

const addressSelect = `
  SELECT
    address_id,
    account_id,
    recipient_name,
    phone_number,
    CASE LOWER(address_type)
      WHEN 'home' THEN 'Nhà riêng'
      WHEN 'office' THEN 'Cơ quan'
      ELSE address_type
    END AS address_type,
    province_name,
    ward_name,
    '' AS district_name,
    detailed_address,
    is_default,
    created_at
  FROM tbl_accountaddress
`;

const getUserId = (req) => req.user?.account_id;

const getUserAddresses = async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const result = await pool.query(
      `${addressSelect}
       WHERE account_id = $1
       ORDER BY is_default DESC, created_at DESC, address_id DESC`,
      [userId],
    );

    res.json({ success: true, data: result.rows, addresses: result.rows });
  } catch (err) {
    console.error('Error fetching user addresses:', err);
    res.status(500).json({ success: false, message: 'Lỗi server khi lấy danh sách địa chỉ: ' + err.message });
  }
};

const getAddressInput = (body = {}, fallback = {}) => ({
  recipientName: body.recipient_name || body.fullname || fallback.recipient_name || '',
  phoneNumber: body.phone_number || body.phone || fallback.phone_number || '',
  addressType: body.address_type || fallback.address_type || 'Nhà riêng',
  detailedAddress: body.detailed_address || body.detail_address || fallback.detailed_address || '',
  wardName: body.ward_name || body.ward || fallback.ward_name || '',
  provinceName: body.province_name || body.province || fallback.province_name || '',
  isDefault: Boolean(body.is_default),
});

const toDatabaseAddressType = (addressType) => (
  addressType === 'Nhà riêng' ? 'home' : addressType === 'Cơ quan' ? 'office' : addressType
);

const addAccountAddress = async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const input = getAddressInput(req.body, req.user);
    if (!input.recipientName || !input.phoneNumber || !input.detailedAddress || !input.provinceName) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền đầy đủ thông tin bắt buộc' });
    }

    const addressCount = await pool.query(
      'SELECT COUNT(*)::int AS count FROM tbl_accountaddress WHERE account_id = $1',
      [userId],
    );
    const shouldBeDefault = input.isDefault || addressCount.rows[0].count === 0;

    if (shouldBeDefault) {
      await pool.query('UPDATE tbl_accountaddress SET is_default = false WHERE account_id = $1', [userId]);
    }

    const result = await pool.query(
      `INSERT INTO tbl_accountaddress
        (account_id, recipient_name, phone_number, address_type, detailed_address, ward_name, province_name, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING address_id`,
      [
        userId,
        input.recipientName,
        input.phoneNumber,
        toDatabaseAddressType(input.addressType),
        input.detailedAddress,
        input.wardName,
        input.provinceName,
        shouldBeDefault,
      ],
    );

    const address = await pool.query(
      `${addressSelect} WHERE address_id = $1 AND account_id = $2`,
      [result.rows[0].address_id, userId],
    );
    res.json({ success: true, address: address.rows[0] });
  } catch (err) {
    console.error('Error adding user address:', err);
    res.status(500).json({ success: false, message: 'Lỗi server khi thêm địa chỉ: ' + err.message });
  }
};

const updateAccountAddress = async (req, res) => {
  try {
    const userId = getUserId(req);
    const addressId = req.params.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const existing = await pool.query(
      'SELECT * FROM tbl_accountaddress WHERE address_id = $1 AND account_id = $2',
      [addressId, userId],
    );
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy địa chỉ' });
    }

    const input = getAddressInput(req.body, existing.rows[0]);
    if (!input.recipientName || !input.phoneNumber || !input.detailedAddress || !input.provinceName) {
      return res.status(400).json({ success: false, message: 'Vui lòng điền đầy đủ thông tin bắt buộc' });
    }

    if (input.isDefault) {
      await pool.query('UPDATE tbl_accountaddress SET is_default = false WHERE account_id = $1', [userId]);
    }

    await pool.query(
      `UPDATE tbl_accountaddress
       SET recipient_name = $1,
           phone_number = $2,
           address_type = $3,
           detailed_address = $4,
           ward_name = $5,
           province_name = $6,
           is_default = $7,
           updated_at = CURRENT_TIMESTAMP
       WHERE address_id = $8 AND account_id = $9`,
      [
        input.recipientName,
        input.phoneNumber,
        toDatabaseAddressType(input.addressType),
        input.detailedAddress,
        input.wardName,
        input.provinceName,
        input.isDefault,
        addressId,
        userId,
      ],
    );

    await ensureDefaultAddress(userId);
    const address = await pool.query(
      `${addressSelect} WHERE address_id = $1 AND account_id = $2`,
      [addressId, userId],
    );
    res.json({ success: true, address: address.rows[0] });
  } catch (err) {
    console.error('Error updating user address:', err);
    res.status(500).json({ success: false, message: 'Lỗi server khi cập nhật địa chỉ: ' + err.message });
  }
};

const ensureDefaultAddress = async (userId) => {
  const checkDefault = await pool.query(
    'SELECT COUNT(*)::int AS count FROM tbl_accountaddress WHERE account_id = $1 AND is_default = true',
    [userId],
  );
  if (checkDefault.rows[0].count === 0) {
    const result = await pool.query(
      `SELECT address_id
       FROM tbl_accountaddress
       WHERE account_id = $1
       ORDER BY created_at DESC, address_id DESC
       LIMIT 1`,
      [userId],
    );
    if (result.rows.length > 0) {
      await pool.query(
        'UPDATE tbl_accountaddress SET is_default = true WHERE address_id = $1 AND account_id = $2',
        [result.rows[0].address_id, userId],
      );
    }
  }
};

const deleteAccountAddress = async (req, res) => {
  try {
    const userId = getUserId(req);
    const addressId = req.params.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const deleted = await pool.query(
      'DELETE FROM tbl_accountaddress WHERE address_id = $1 AND account_id = $2 RETURNING is_default',
      [addressId, userId],
    );
    if (deleted.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy địa chỉ' });
    }

    if (deleted.rows[0].is_default) {
      await ensureDefaultAddress(userId);
    }
    res.json({ success: true, message: 'Đã xóa địa chỉ thành công' });
  } catch (err) {
    console.error('Error deleting user address:', err);
    res.status(500).json({ success: false, message: 'Lỗi server khi xóa địa chỉ: ' + err.message });
  }
};

const setDefaultAddress = async (req, res) => {
  try {
    const userId = getUserId(req);
    const addressId = req.params.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const address = await pool.query(
      'SELECT address_id FROM tbl_accountaddress WHERE address_id = $1 AND account_id = $2',
      [addressId, userId],
    );
    if (address.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy địa chỉ' });
    }

    await pool.query('UPDATE tbl_accountaddress SET is_default = false WHERE account_id = $1', [userId]);
    await pool.query(
      'UPDATE tbl_accountaddress SET is_default = true, updated_at = CURRENT_TIMESTAMP WHERE address_id = $1 AND account_id = $2',
      [addressId, userId],
    );

    const result = await pool.query(
      `${addressSelect} WHERE address_id = $1 AND account_id = $2`,
      [addressId, userId],
    );
    res.json({ success: true, message: 'Đã đặt làm địa chỉ mặc định', address: result.rows[0] });
  } catch (err) {
    console.error('Error setting default address:', err);
    res.status(500).json({ success: false, message: 'Lỗi server khi đặt địa chỉ mặc định: ' + err.message });
  }
};

module.exports = {
  getUserAddresses,
  addAccountAddress,
  updateAccountAddress,
  deleteAccountAddress,
  setDefaultAddress,
};
