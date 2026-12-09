const express = require('express');
const { randomUUID } = require('node:crypto');
const { forwardChat, forwardHistory } = require('../../controllers/users/Chatbot_Controller');
const { requireChatUser } = require('../../middleware/requireUser');

const router = express.Router();

const INVALID_CHAT_REQUEST_RESPONSE = {
  success: false,
  reply: 'Tin nhắn hoặc phiên trò chuyện không hợp lệ.',
  intent: 'INPUT.INVALID',
  quick_replies: [],
};

const CHAT_SERVICE_ERROR_RESPONSE = {
  success: false,
  reply: 'Hiện trợ lý AI chưa thể phản hồi. Bạn vui lòng thử lại sau nhé.',
  intent: 'SERVICE.UNAVAILABLE',
  quick_replies: [],
};

const assignCorrelationId = (req, res, next) => {
  req.chatCorrelationId = randomUUID();
  res.setHeader('X-Correlation-ID', req.chatCorrelationId);
  console.info(JSON.stringify({
    diagnostic_code: 'CHAT_REQUEST_STARTED',
    correlation_id: req.chatCorrelationId,
  }));
  next();
};

router.get('/history', assignCorrelationId, requireChatUser, forwardHistory);

router.post(
  '/chat',
  assignCorrelationId,
  requireChatUser,
  express.json({ limit: '100kb' }),
  forwardChat,
);

router.use((error, req, res, _next) => {
  const isTooLarge = error && error.type === 'entity.too.large';
  const isMalformedJson = error && error.type === 'entity.parse.failed';
  const response = isTooLarge || isMalformedJson
    ? INVALID_CHAT_REQUEST_RESPONSE
    : CHAT_SERVICE_ERROR_RESPONSE;
  const status = isTooLarge ? 413 : isMalformedJson ? 400 : 500;
  const errorName = error && typeof error.name === 'string'
    && /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(error.name)
    ? error.name
    : 'Error';
  console.error(JSON.stringify({
    diagnostic_code: isTooLarge
      ? 'CHAT_REQUEST_TOO_LARGE'
      : isMalformedJson
        ? 'CHAT_REQUEST_INVALID_JSON'
        : 'CHAT_ROUTE_ERROR',
    correlation_id: req.chatCorrelationId || null,
    error_name: errorName,
    http_status: status,
  }));
  return res.status(status).json(response);
});

module.exports = router;
