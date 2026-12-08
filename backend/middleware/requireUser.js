const pool = require('../db');
const { verifyToken } = require('../utils/auth');

const AUTH_QUERY_TIMEOUT_MS = 8000;

const safeErrorName = (error) =>
  error && typeof error.name === 'string'
    && /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(error.name)
    ? error.name
    : 'Error';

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
  const [scheme, token, ...extraParts] = authorization.trim().split(/\s+/);
  if (
    scheme !== 'Bearer'
    || !token
    || extraParts.length > 0
    || token === 'undefined'
    || token === 'null'
  ) {
    return { error: 'unauthorized' };
  }

  const claims = verifyToken(token);
  if (!claims) return { error: 'unauthorized' };

  try {
    const result = await pool.query(
      {
        text: 'SELECT account_id, username, fullname, email, phone FROM tbl_account WHERE account_id = $1 AND isactive = true',
        values: [claims.sub],
        query_timeout: AUTH_QUERY_TIMEOUT_MS,
      },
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
    console.error(JSON.stringify({
      diagnostic_code: 'ACCOUNT_AUTH_UNAVAILABLE',
      error_name: safeErrorName(result.cause),
    }));
    return res.status(500).json({ message: 'Không thể xác minh tài khoản' });
  }
  req.user = result.user;
  return next();
};

const requireChatUser = async (req, res, next) => {
  const result = await authenticateRequest(req);
  if (result.error === 'unauthorized' || result.error === 'inactive') {
    console.warn(JSON.stringify({
      diagnostic_code: 'CHAT_AUTH_REJECTED',
      correlation_id: req.chatCorrelationId || null,
    }));
    return res.status(401).json(CHAT_LOGIN_RESPONSE);
  }
  if (result.error) {
    console.error(JSON.stringify({
      diagnostic_code: 'CHAT_AUTH_UNAVAILABLE',
      correlation_id: req.chatCorrelationId || null,
      error_name: safeErrorName(result.cause),
    }));
    return res.status(503).json(CHAT_AUTH_UNAVAILABLE_RESPONSE);
  }
  req.user = result.user;
  console.info(JSON.stringify({
    diagnostic_code: 'CHAT_AUTH_ACCEPTED',
    correlation_id: req.chatCorrelationId || null,
  }));
  return next();
};

module.exports = requireUser;
module.exports.requireChatUser = requireChatUser;
