const pool = require('../../db');
const fs = require('fs');
const path = require('path');
const avatarDirectory = path.join(__dirname, '..', '..', 'public', 'media', 'account');

const getAccountColumns = async () => {
  const result = await pool.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'tbl_account'`,
  );
  return new Set(result.rows.map((row) => row.column_name));
};

const toProfileData = (account) => {
  let day = '';
  let month = '';
  let year = '';

  if (account.birthday) {
    const rawBirthday = account.birthday instanceof Date
      ? account.birthday.toISOString().slice(0, 10)
      : String(account.birthday).split('T')[0];
    const parts = rawBirthday.split('-');
    if (parts.length === 3) {
      [year, month, day] = parts;
      month = String(Number(month));
      day = String(Number(day));
    }
  }

  return {
    account_id: account.account_id,
    email: account.email || '',
    fullname: account.fullname || '',
    gender: account.gender || 'Nữ',
    day,
    month,
    year,
    is_receive_promo: account.email_promo === true,
    is_agree_policy: account.policy_agree !== false,
    avatar_url: account.avatar || '',
    phone: account.phone || '',
  };
};

const getInformation = async (req, res) => {
  try {
    const columns = await getAccountColumns();
    const optionalColumns = ['birthday', 'email_promo', 'policy_agree', 'avatar', 'phone']
      .filter((column) => columns.has(column));
    const selectColumns = ['account_id', 'email', 'fullname', 'gender', ...optionalColumns]
      .filter((column) => columns.has(column));
    const result = await pool.query(
      `SELECT ${selectColumns.join(', ')}
       FROM tbl_account
       WHERE account_id = $1 AND isactive = true`,
      [req.user.account_id],
    );

    const account = result.rows[0];
    if (!account) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' });
    }

    const data = toProfileData(account);
    return res.status(200).json({ success: true, data, user: data });
  } catch (err) {
    console.error('getInformation error:', err.message);
    return res.status(500).json({ success: false, message: 'Không thể tải thông tin tài khoản' });
  }
};

const updateInformation = async (req, res) => {
  const {
    fullname,
    gender,
    day,
    month,
    year,
    is_receive_promo,
    is_agree_policy,
    avatar_url,
    phone,
  } = req.body;

  let birthday = undefined;
  if (day !== undefined || month !== undefined || year !== undefined) {
    if (day || month || year) {
      if (!day || !month || !year) {
        return res.status(400).json({
          success: false,
          message: 'Ngày sinh phải gồm đầy đủ ngày, tháng và năm',
        });
      }
      birthday = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    } else {
      birthday = null;
    }
  }

  try {
    const columns = await getAccountColumns();
    const updates = [];
    const values = [];
    const addUpdate = (column, value) => {
      if (columns.has(column)) {
        values.push(value);
        updates.push(`${column} = $${values.length}`);
      }
    };

    if (fullname !== undefined) {
      addUpdate('fullname', typeof fullname === 'string' ? fullname.trim() : '');
    }
    if (gender !== undefined) {
      addUpdate('gender', gender || 'Nữ');
    }
    if (birthday !== undefined) {
      addUpdate('birthday', birthday);
    }
    if (is_receive_promo !== undefined) {
      addUpdate('email_promo', is_receive_promo === true || is_receive_promo === 'true');
    }
    if (is_agree_policy !== undefined) {
      addUpdate('policy_agree', is_agree_policy !== false && is_agree_policy !== 'false');
    }
    if (phone !== undefined) {
      addUpdate('phone', typeof phone === 'string' ? phone.trim() : phone);
    }

    const newAvatar = req.file
      ? `/media/account/${req.file.filename}`
      : (typeof avatar_url === 'string' && avatar_url.trim() ? avatar_url.trim() : undefined);
    if (req.file) {
      const current = await pool.query(
        'SELECT avatar FROM tbl_account WHERE account_id = $1',
        [req.user.account_id],
      );
      const oldAvatar = current.rows[0]?.avatar;
      if (oldAvatar) {
        const oldAvatarPath = path.join(avatarDirectory, path.basename(oldAvatar));
        if (oldAvatarPath !== path.join(avatarDirectory, req.file.filename) && fs.existsSync(oldAvatarPath)) {
          fs.unlinkSync(oldAvatarPath);
        }
      }
    }
    if (newAvatar !== undefined) {
      addUpdate('avatar', newAvatar);
    }

    if (!updates.length) {
      return res.status(400).json({ success: false, message: 'Không có thông tin nào được cập nhật' });
    }

    values.push(req.user.account_id);
    const result = await pool.query(
      `UPDATE tbl_account
       SET ${updates.join(', ')}
       WHERE account_id = $${values.length} AND isactive = true
       RETURNING *`,
      values,
    );

    const account = result.rows[0];
    if (!account) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản' });
    }

    const data = toProfileData(account);
    return res.status(200).json({
      success: true,
      message: 'Cập nhật thông tin tài khoản thành công!',
      data,
      user: data,
    });
  } catch (err) {
    console.error('updateInformation error:', err.message);
    return res.status(500).json({ success: false, message: 'Không thể cập nhật thông tin tài khoản' });
  }
};

module.exports = { getInformation, updateInformation };
