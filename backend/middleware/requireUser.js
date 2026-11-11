const pool = require('../db');
const { verifyToken } = require('../utils/auth');

const requireUser = async (req, res, next) => {
  const authorization = req.get('authorization') || '';
  const [scheme, token] = authorization.trim().split(/\s+/);
  if (scheme !== 'Bearer' || !token || token === 'undefined' || token === 'null') {
    return res.status(401).json({ success: false, message: 'Token không hợp lệ hoặc đã hết hạn' });
  }

  const claims = verifyToken(token);
  if (!claims) return res.status(401).json({ success: false, message: 'Token không hợp lệ hoặc đã hết hạn' });

  try {
    const result = await pool.query(
      'SELECT account_id, username, fullname, email, phone FROM tbl_account WHERE account_id = $1 AND isactive = true',
      [claims.sub],
    );
    if (!result.rows[0]) return res.status(401).json({ message: 'Không tìm thấy tài khoản đang hoạt động' });
    req.user = result.rows[0];
    next();
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Không thể xác minh tài khoản' });
  }
};

module.exports = requireUser;
