const pool = require('../../db');
const { hashPassword, signToken, verifyPassword, verifyToken } = require('../../utils/auth');

const login = async (req, res) => {
  const identifier = typeof req.body.identifier === 'string' ? req.body.identifier.trim() : (typeof req.body.account === 'string' ? req.body.account.trim() : '');
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!identifier || !password) return res.status(400).json({ message: 'Vui lòng nhập tài khoản và mật khẩu' });

  try {
    const result = await pool.query(
      'SELECT account.account_id, account.username, account.password, account.fullname, account.email, account.phone, account.gender, account.birthday, account.role_id, account.isactive, role.rolename, role.isactive AS role_isactive FROM tbl_account account LEFT JOIN tbl_role role ON role.role_id = account.role_id WHERE LOWER(account.username) = LOWER($1) OR LOWER(account.email) = LOWER($1) OR account.phone = $1 LIMIT 1',
      [identifier]
    );
    const account = result.rows[0];
    if (!account || !account.isactive) return res.status(401).json({ message: 'Tài khoản hoặc mật khẩu không chính xác' });

    const passwordResult = await verifyPassword(password, account.password);
    if (!passwordResult.valid) return res.status(401).json({ message: 'Tài khoản hoặc mật khẩu không chính xác' });
    if (account.role_isactive === false) {
      return res.status(403).json({ message: 'Vai trò của tài khoản hiện đang ngừng hoạt động' });
    }

    if (passwordResult.needsRehash) {
      const passwordHash = await hashPassword(password);
      await pool.query('UPDATE tbl_account SET password = $1 WHERE account_id = $2', [passwordHash, account.account_id]);
    }
    await pool.query('UPDATE tbl_account SET lastlogin = CURRENT_TIMESTAMP WHERE account_id = $1', [account.account_id]);

    res.json({
      token: signToken(account.account_id),
      user: {
        account_id: account.account_id,
        username: account.username,
        fullname: account.fullname,
        email: account.email,
        phone: account.phone,
        gender: account.gender,
        birthday: account.birthday,
        role: account.rolename,
      },
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Không thể đăng nhập lúc này' });
  }
};

const register = async (req, res) => {
  try {
    const body = req.body;
    const username = typeof body.account === 'string' ? body.account.trim() : (typeof body.username === 'string' ? body.username.trim() : '');
    const password = typeof body.password === 'string' ? body.password : '';
    const fullname = typeof body.fullName === 'string' ? body.fullName.trim() : (typeof body.fullname === 'string' ? body.fullname.trim() : 'Khách hàng');
    const email = username.includes('@') ? username : (typeof body.email === 'string' ? body.email.trim() : null);
    const phone = !username.includes('@') && /^\d+$/.test(username) ? username : (typeof body.phone === 'string' ? body.phone.trim() : null);
    const gender = typeof body.gender === 'string' ? body.gender.trim() : null;

    const birthday = body.birthday || (body.year && body.month && body.day ? `${body.year}-${String(body.month).padStart(2, '0')}-${String(body.day).padStart(2, '0')}` : null);

    if (!username || !password) {
      return res.status(400).json({ message: 'Vui lòng nhập tài khoản/email/số điện thoại và mật khẩu' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 6 ký tự' });
    }

    let roleResult = await pool.query("SELECT role_id FROM tbl_role WHERE LOWER(rolename) IN ('user', 'khách hàng', 'customer') LIMIT 1");
    let roleId = roleResult.rows[0]?.role_id;
    if (!roleId) {
      const anyRole = await pool.query("SELECT role_id FROM tbl_role ORDER BY role_id LIMIT 1");
      roleId = anyRole.rows[0]?.role_id || 1;
    }

    const passwordHash = await hashPassword(password);
    const result = await pool.query(
      'INSERT INTO tbl_account (username, password, fullname, email, phone, gender, birthday, role_id, isactive) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true) RETURNING account_id, username, fullname, email, phone, gender, birthday, role_id',
      [username, passwordHash, fullname, email, phone, gender, birthday, roleId]
    );

    const account = result.rows[0];
    res.status(201).json({
      message: 'Đăng ký thành công',
      token: signToken(account.account_id),
      user: {
        account_id: account.account_id,
        username: account.username,
        fullname: account.fullname,
        email: account.email,
        phone: account.phone,
        gender: account.gender,
        birthday: account.birthday,
      },
    });
  } catch (err) {
    console.error(err.message);
    if (err.code === '23505') return res.status(409).json({ message: 'Tên tài khoản hoặc email/SĐT đã tồn tại' });
    res.status(500).json({ message: 'Không thể đăng ký tài khoản lúc này' });
  }
};

const getCurrentUser = async (req, res) => {
  try {
    const authorization = req.get('authorization') || '';
    const [scheme, token] = authorization.split(' ');
    if (scheme !== 'Bearer' || !token) return res.status(401).json({ message: 'Vui lòng đăng nhập' });

    const claims = verifyToken(token);
    if (!claims) return res.status(401).json({ message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' });

    const result = await pool.query(
      'SELECT account.account_id, account.username, account.fullname, account.email, account.phone, account.gender, account.birthday, account.avatar, role.rolename AS role FROM tbl_account account LEFT JOIN tbl_role role ON role.role_id = account.role_id WHERE account.account_id = $1 AND account.isactive = true',
      [claims.sub]
    );
    const user = result.rows[0];
    if (!user) return res.status(404).json({ message: 'Không tìm thấy tài khoản' });
    res.json({
      user: {
        ...user,
        avatar_url: user.avatar || '',
      },
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Không thể tải thông tin tài khoản' });
  }
};

module.exports = { login, register, getCurrentUser };
