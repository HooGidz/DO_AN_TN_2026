const pool = require('../../db');
const { hashPassword, signToken, verifyPassword } = require('../../utils/auth');

const login = async (req, res) => {
  const identifier = typeof req.body.identifier === 'string' ? req.body.identifier.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!identifier || !password) return res.status(400).json({ message: 'Vui lòng nhập tài khoản và mật khẩu' });

  try {
    const result = await pool.query(
      'SELECT account.account_id, account.username, account.password, account.fullname, account.email, account.role_id, account.isactive, role.rolename, role.isactive AS role_isactive FROM tbl_account account LEFT JOIN tbl_role role ON role.role_id = account.role_id WHERE LOWER(account.username) = LOWER($1) OR LOWER(account.email) = LOWER($1) LIMIT 1',
      [identifier]
    );
    const account = result.rows[0];
    if (!account || !account.isactive) return res.status(401).json({ message: 'Tài khoản hoặc mật khẩu không chính xác' });

    const passwordResult = await verifyPassword(password, account.password);
    if (!passwordResult.valid) return res.status(401).json({ message: 'Tài khoản hoặc mật khẩu không chính xác' });
    if (String(account.rolename).toLowerCase() !== 'admin' || account.role_isactive === false) {
      return res.status(403).json({ message: 'Chỉ tài khoản có vai trò Admin mới được phép truy cập' });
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
        role: account.rolename,
      },
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Không thể đăng nhập lúc này' });
  }
};

const getCurrentAdmin = (req, res) => res.json({ user: req.admin });

module.exports = { login, getCurrentAdmin };
