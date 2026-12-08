const pool = require('../db');
const { verifyToken } = require('../utils/auth');

const CHAT_LOGIN_RESPONSE = {
  success: false,
  reply: 'Chào bạn! 😊\n\nRất vui vì bạn quan tâm đến HoGi Cosmetic. Để sử dụng trợ lý AI và nhận tư vấn về sản phẩm, chăm sóc da cũng như các dịch vụ của chúng mình, bạn vui lòng đăng nhập hoặc đăng ký tài khoản nhé!\n\nSau khi đăng nhập, mình sẽ sẵn sàng hỗ trợ bạn. 💚',
  intent: 'AUTH.REQUIRED',
  quick_replies: [],
};

const CHAT_AUTH_UNAVAILABLE_RESPONSE = {
  success: false,
  reply: 'Hiện chưa thể xác minh tài khoản của bạn. Vui lòng thử lại sau.',
  intent: 'AUTH.UNAVAILABLE',
  quick_replies: [],
};

const authenticateRequest = async (req) => {
  const authorization = req.get('authorization') || '';
  const [scheme, token] = authorization.trim().split(/\s+/);
  if (scheme !== 'Bearer' || !token || token === 'undefined' || token === 'null') {
    return { error: 'unauthorized' };
  }

  const claims = verifyToken(token);
  if (!claims) return { error: 'unauthorized' };

  try {
    const result = await pool.query(
      'SELECT account_id, username, fullname, email, phone FROM tbl_account WHERE account_id = $1 AND isactive = true',
      [claims.sub],
    );
    if (!result.rows[0]) return { error: 'inactive' };
    return { user: result.rows[0] };
  } catch (err) {
    return { error: 'unavailable', cause: err };
  }
};

const requireUser = async (req, res, next) => {
  const result = await authenticateRequest(req);
  if (result.error === 'unauthorized') {
    return res.status(401).json({
      success: false,
      message: 'Token không hợp lệ hoặc đã hết hạn',
    });
  }
  if (result.error === 'inactive') {
    return res.status(401).json({
      message: 'Không tìm thấy tài khoản đang hoạt động',
    });
  }
  if (result.error) {
    console.error(result.cause.message);
    return res.status(500).json({ message: 'Không thể xác minh tài khoản' });
  }
  req.user = result.user;
  return next();
};

const requireChatUser = async (req, res, next) => {
  const result = await authenticateRequest(req);
  if (result.error === 'unauthorized' || result.error === 'inactive') {
    return res.status(401).json(CHAT_LOGIN_RESPONSE);
  }
  if (result.error) {
    console.error('Chatbot account verification failed:', result.cause.name);
    return res.status(503).json(CHAT_AUTH_UNAVAILABLE_RESPONSE);
  }
  req.user = result.user;
  return next();
};

module.exports = requireUser;
module.exports.requireChatUser = requireChatUser;
