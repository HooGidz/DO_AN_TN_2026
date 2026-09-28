const pool = require('../db');
const { verifyToken } = require('../utils/auth');

const requireAdmin = async (req, res, next) => {
  const authorization = req.get('authorization') || '';
  const [scheme, token] = authorization.split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ message: 'Vui lòng đăng nhập để tiếp tục' });

  const claims = verifyToken(token);
  if (!claims) return res.status(401).json({ message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' });

  try {
    const result = await pool.query(
      'SELECT account.account_id, account.username, account.fullname, account.email, role.rolename AS role FROM tbl_account account JOIN tbl_role role ON role.role_id = account.role_id WHERE account.account_id = $1 AND account.isactive = true AND role.isactive = true',
      [claims.sub]
    );
    const admin = result.rows[0];
    if (!admin || String(admin.role).toLowerCase() !== 'admin') {
      return res.status(403).json({ message: 'Chỉ tài khoản có vai trò Admin mới được phép truy cập' });
    }
    req.admin = admin;
    next();
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Không thể xác minh quyền truy cập' });
  }
};

module.exports = requireAdmin;
