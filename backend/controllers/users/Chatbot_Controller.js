const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');

const CHAT_SERVICE_ERROR_RESPONSE = {
  success: false,
  reply: 'Hiện trợ lý AI chưa thể phản hồi. Bạn vui lòng thử lại sau nhé.',
  intent: 'SERVICE.UNAVAILABLE',
  quick_replies: [],
};

const INVALID_CHAT_REQUEST_RESPONSE = {
  success: false,
  reply: 'Tin nhắn hoặc phiên trò chuyện không hợp lệ.',
  intent: 'INPUT.INVALID',
  quick_replies: [],
};

const FORWARDED_ERROR_STATUSES = new Set([400, 404, 409, 413, 422, 500, 503]);
const MAX_CHAT_MESSAGE_LENGTH = 10000;
const MAX_CHAT_SESSION_ID_LENGTH = 200;
const NETWORK_ERROR_CODES = new Set([
  'ECONNABORTED',
  'ECONNREFUSED',
  'ECONNRESET',
  'EAI_AGAIN',
  'ENOTFOUND',
  'UND_ERR_CONNECT',
  'UND_ERR_RESOLVE',
  'UND_ERR_SOCKET',
]);
const TIMEOUT_ERROR_CODES = new Set([
  'ETIMEDOUT',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
]);
const SAFE_ERROR_CODES = new Set([
  ...NETWORK_ERROR_CODES,
  ...TIMEOUT_ERROR_CODES,
  'ERR_INVALID_URL',
]);
const CONTENT_TYPE_PATTERN = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i;
const ERROR_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9]{0,39}$/;

const isChatResponse = (data) =>
  data &&
  typeof data.success === 'boolean' &&
  typeof data.reply === 'string' &&
  typeof data.intent === 'string' &&
  Array.isArray(data.quick_replies);

const safeContentType = (value) => {
  if (typeof value !== 'string') return null;
  const mediaType = value.split(';', 1)[0].trim().toLowerCase();
  return CONTENT_TYPE_PATTERN.test(mediaType) ? mediaType : null;
};

const safeErrorName = (error) => {
  const name = error && typeof error.name === 'string' ? error.name : 'Error';
  return ERROR_NAME_PATTERN.test(name) ? name : 'Error';
};

const safeErrorCode = (error) => {
  const code =
    error && (error.code || (error.cause && error.cause.code));
  return SAFE_ERROR_CODES.has(code) ? code : null;
};

const isTimeoutError = (error, timeoutExpired) =>
  Boolean(timeoutExpired) ||
  safeErrorName(error) === 'TimeoutError' ||
  TIMEOUT_ERROR_CODES.has(safeErrorCode(error));

const isNetworkError = (error) => {
  const code = safeErrorCode(error);
  if (NETWORK_ERROR_CODES.has(code)) return true;
  if (code) return false;
  return safeErrorName(error) === 'TypeError';
};

const logDiagnostic = ({
  diagnosticCode,
  correlationId,
  phase,
  upstreamStatus = null,
  contentType = null,
  error = null,
  startedAt,
}) => {
  const record = {
    diagnostic_code: diagnosticCode,
    correlation_id: correlationId,
    phase,
    upstream_status: Number.isInteger(upstreamStatus) ? upstreamStatus : null,
    content_type: contentType,
    error_name: error ? safeErrorName(error) : null,
    error_code: error ? safeErrorCode(error) : null,
    duration_ms: Math.max(0, Math.round(performance.now() - startedAt)),
  };
  console.error(JSON.stringify(record));
};

const forwardChat = async (req, res) => {
  const startedAt = performance.now();
  const correlationId = req.chatCorrelationId || randomUUID();
  res.setHeader('X-Correlation-ID', correlationId);

  const internalSecret = (process.env.CHATBOT_INTERNAL_SECRET || '').trim();
  if (!internalSecret) {
    logDiagnostic({
      diagnosticCode: 'CHAT_CONFIG_MISSING',
      correlationId,
      phase: 'configuration',
      startedAt,
    });
    return res.status(503).json(CHAT_SERVICE_ERROR_RESPONSE);
  }

  const userId = Number(req.user && req.user.account_id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(401).json({
      success: false,
      reply: 'Vui lòng đăng nhập để sử dụng trợ lý AI.',
      intent: 'AUTH.REQUIRED',
      quick_replies: [],
    });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const message =
    typeof body.message === 'string' && body.message.trim()
      ? body.message
      : body.text;
  const sessionId = body.session_id || body.sessionId;
  const cleanSessionId =
    typeof sessionId === 'string' ? sessionId.trim() : '';
  if (
    typeof message !== 'string' ||
    !message.trim() ||
    !cleanSessionId ||
    Array.from(cleanSessionId).length > MAX_CHAT_SESSION_ID_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(cleanSessionId)
  ) {
    return res.status(400).json(INVALID_CHAT_REQUEST_RESPONSE);
  }
  if (Array.from(message).length > MAX_CHAT_MESSAGE_LENGTH) {
    return res.status(413).json(INVALID_CHAT_REQUEST_RESPONSE);
  }

  const aiServiceUrl = (
    process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000'
  ).replace(/\/+$/, '');
  const headers = {
    'Content-Type': 'application/json',
    'X-Chatbot-Internal-Secret': internalSecret,
    'X-Chatbot-User-Id': String(userId),
    'X-Correlation-ID': correlationId,
  };
  const authorization = req.get('authorization');
  if (authorization) headers.Authorization = authorization;

  let phase = 'upstream_fetch';
  let upstreamStatus = null;
  let contentType = null;
  let timeoutHandle = null;
  let timeoutExpired = false;
  let clientDisconnected = Boolean(req.aborted || res.destroyed);
  const abortController = new AbortController();
  const abortForClientDisconnect = () => {
    if (!res.writableEnded) {
      clientDisconnected = true;
      abortController.abort();
    }
  };

  try {
    if (typeof res.once === 'function') {
      res.once('close', abortForClientDisconnect);
    }
    if (clientDisconnected) {
      abortForClientDisconnect();
      return;
    }
    timeoutHandle = setTimeout(() => {
      timeoutExpired = true;
      abortController.abort();
    }, 15000);
    const response = await fetch(`${aiServiceUrl}/api/v1/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message,
        session_id: cleanSessionId,
      }),
      signal: abortController.signal,
    });
    upstreamStatus = response.status;
    phase = 'upstream_response';
    contentType = safeContentType(response.headers.get('content-type'));

    phase = 'upstream_json';
    const data = await response.json();
    if (clientDisconnected || res.destroyed) return;

    phase = 'upstream_contract';
    if (!isChatResponse(data)) {
      logDiagnostic({
        diagnosticCode: 'CHAT_UPSTREAM_INVALID_RESPONSE',
        correlationId,
        phase,
        upstreamStatus,
        contentType,
        startedAt,
      });
      return res.status(502).json(CHAT_SERVICE_ERROR_RESPONSE);
    }

    if (response.status === 401) {
      logDiagnostic({
        diagnosticCode: 'CHAT_UPSTREAM_AUTH_ERROR',
        correlationId,
        phase,
        upstreamStatus,
        contentType,
        startedAt,
      });
      return res.status(502).json(CHAT_SERVICE_ERROR_RESPONSE);
    }

    if (!response.ok && !FORWARDED_ERROR_STATUSES.has(response.status)) {
      logDiagnostic({
        diagnosticCode: 'CHAT_UPSTREAM_HTTP_ERROR',
        correlationId,
        phase,
        upstreamStatus,
        contentType,
        startedAt,
      });
      return res.status(502).json(CHAT_SERVICE_ERROR_RESPONSE);
    }

    return res.status(response.status).json(data);
  } catch (error) {
    if (clientDisconnected || res.destroyed) {
      logDiagnostic({
        diagnosticCode: 'CHAT_CLIENT_DISCONNECTED',
        correlationId,
        phase,
        upstreamStatus,
        contentType,
        startedAt,
      });
      return;
    }
    let diagnosticCode = 'CHAT_CONTROLLER_UNEXPECTED_ERROR';
    if (isTimeoutError(error, timeoutExpired)) {
      diagnosticCode = 'CHAT_UPSTREAM_TIMEOUT';
    } else if (phase === 'upstream_json') {
      diagnosticCode = 'CHAT_UPSTREAM_INVALID_JSON';
    } else if (phase === 'upstream_fetch' && isNetworkError(error)) {
      diagnosticCode = 'CHAT_UPSTREAM_NETWORK_ERROR';
    }

    logDiagnostic({
      diagnosticCode,
      correlationId,
      phase,
      upstreamStatus,
      contentType,
      error,
      startedAt,
    });
    return res.status(502).json(CHAT_SERVICE_ERROR_RESPONSE);
  } finally {
    if (timeoutHandle !== null) clearTimeout(timeoutHandle);
    if (typeof res.off === 'function') {
      res.off('close', abortForClientDisconnect);
    } else if (typeof res.removeListener === 'function') {
      res.removeListener('close', abortForClientDisconnect);
    }
  }
};

const forwardHistory = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const userId = Number(req.user && req.user.account_id);
  const secret = (process.env.CHATBOT_INTERNAL_SECRET || '').trim();
  const sessionId = typeof req.query.session_id === 'string' ? req.query.session_id.trim() : '';
  if (!Number.isSafeInteger(userId) || userId <= 0) return res.status(401).json(CHAT_SERVICE_ERROR_RESPONSE);
  if (!secret) return res.status(503).json(CHAT_SERVICE_ERROR_RESPONSE);
  if (!sessionId || Array.from(sessionId).length > MAX_CHAT_SESSION_ID_LENGTH || /[\u0000-\u001f\u007f]/.test(sessionId)) {
    return res.status(400).json(INVALID_CHAT_REQUEST_RESPONSE);
  }
  try {
    const base = (process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
    const response = await fetch(`${base}/api/v1/chat/history?session_id=${encodeURIComponent(sessionId)}`, {
      headers: { 'X-Chatbot-Internal-Secret': secret, 'X-Chatbot-User-Id': String(userId) },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return res.status(502).json(CHAT_SERVICE_ERROR_RESPONSE);
    const data = await response.json();
    if (!data || data.success !== true || !Array.isArray(data.history) ||
        !data.history.every(item => item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string')) {
      return res.status(502).json(CHAT_SERVICE_ERROR_RESPONSE);
    }
    return res.json(data);
  } catch (error) {
    return res.status(502).json(CHAT_SERVICE_ERROR_RESPONSE);
  }
};

module.exports = { forwardChat, forwardHistory };
