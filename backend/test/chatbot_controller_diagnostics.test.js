const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { forwardChat } = require('../controllers/users/Chatbot_Controller');

const PRIVATE_VALUES = [
  'PRIVATE_INTERNAL_SECRET',
  'PRIVATE_TOKEN',
  'PRIVATE_MESSAGE',
  'PRIVATE_USER_ID',
  'PRIVATE_SESSION_ID',
  'PRIVATE_RESPONSE_BODY',
];

const makeResponse = (status, data, contentType = 'application/json; charset=utf-8') => ({
  ok: status >= 200 && status < 300,
  status,
  headers: {
    get(name) {
      return name.toLowerCase() === 'content-type' ? contentType : null;
    },
  },
  async json() {
    return data;
  },
});

const makeRequest = () => ({
  headers: { 'x-correlation-id': '00000000-0000-4000-8000-000000000001' },
  user: { account_id: 73194 },
  body: {
    message: PRIVATE_VALUES[2],
    session_id: PRIVATE_VALUES[4],
  },
  get(name) {
    return name.toLowerCase() === 'authorization'
      ? `Bearer ${PRIVATE_VALUES[1]}`
      : undefined;
  },
});

async function invokeController({
  secret = PRIVATE_VALUES[0],
  fetchImpl,
  request = makeRequest(),
  response: suppliedResponse,
} = {}) {
  const previousSecret = process.env.CHATBOT_INTERNAL_SECRET;
  const previousUrl = process.env.AI_SERVICE_URL;
  const previousFetch = global.fetch;
  const previousConsoleError = console.error;
  const logs = [];
  const response = suppliedResponse || {
    statusCode: null,
    headers: {},
    body: null,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  if (secret === null) delete process.env.CHATBOT_INTERNAL_SECRET;
  else process.env.CHATBOT_INTERNAL_SECRET = secret;
  process.env.AI_SERVICE_URL = 'http://ai-service.test/';
  global.fetch = fetchImpl || (async () => makeResponse(200, {
    success: true,
    reply: 'OK',
    intent: 'PRODUCT.SEARCH',
    quick_replies: [],
  }));
  console.error = (message) => logs.push(message);

  try {
    await forwardChat(request, response);
  } finally {
    if (previousSecret === undefined) delete process.env.CHATBOT_INTERNAL_SECRET;
    else process.env.CHATBOT_INTERNAL_SECRET = previousSecret;
    if (previousUrl === undefined) delete process.env.AI_SERVICE_URL;
    else process.env.AI_SERVICE_URL = previousUrl;
    global.fetch = previousFetch;
    console.error = previousConsoleError;
  }

  return { response, logs };
}

function diagnosticRecord(logs, expectedCode) {
  assert.equal(logs.length, 1);
  const record = JSON.parse(logs[0]);
  assert.equal(record.diagnostic_code, expectedCode);
  assert.deepEqual(Object.keys(record).sort(), [
    'content_type',
    'correlation_id',
    'diagnostic_code',
    'duration_ms',
    'error_code',
    'error_name',
    'phase',
    'upstream_status',
  ]);
  assert.ok(Number.isInteger(record.duration_ms));
  assert.ok(record.duration_ms >= 0);
  return record;
}

test('message length is rejected before the upstream request', async () => {
  const request = makeRequest();
  request.body.message = 'x'.repeat(10001);
  let fetchCalled = false;
  const { response } = await invokeController({
    request,
    fetchImpl: async () => {
      fetchCalled = true;
      throw new Error('must not fetch');
    },
  });

  assert.equal(response.statusCode, 413);
  assert.equal(response.body.intent, 'INPUT.INVALID');
  assert.equal(fetchCalled, false);
});

test('client disconnect aborts the upstream request without writing a response', async () => {
  const request = makeRequest();
  const response = new EventEmitter();
  response.statusCode = null;
  response.headers = {};
  response.body = null;
  response.writableEnded = false;
  response.destroyed = false;
  response.setHeader = function setHeader(name, value) {
    this.headers[name.toLowerCase()] = value;
  };
  response.status = function status(code) {
    this.statusCode = code;
    return this;
  };
  response.json = function json(body) {
    this.body = body;
    this.writableEnded = true;
    return this;
  };

  let signal;
  const { logs } = await invokeController({
    request,
    response,
    fetchImpl: async (_url, options) => {
      signal = options.signal;
      setImmediate(() => response.emit('close'));
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const error = new Error('PRIVATE_RESPONSE_BODY');
          error.name = 'AbortError';
          reject(error);
        });
      });
    },
  });

  assert.equal(signal.aborted, true);
  assert.equal(response.statusCode, null);
  assert.equal(response.body, null);
  assert.equal(diagnosticRecord(logs, 'CHAT_CLIENT_DISCONNECTED').error_name, null);
});

test('missing internal secret logs config code and preserves 503 fallback', async () => {
  let fetchCalled = false;
  const { response, logs } = await invokeController({
    secret: null,
    fetchImpl: async () => {
      fetchCalled = true;
      throw new Error('must not fetch');
    },
  });

  assert.equal(fetchCalled, false);
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.body, {
    success: false,
    reply: 'Hiện trợ lý AI chưa thể phản hồi. Bạn vui lòng thử lại sau nhé.',
    intent: 'SERVICE.UNAVAILABLE',
    quick_replies: [],
  });
  assert.equal(diagnosticRecord(logs, 'CHAT_CONFIG_MISSING').upstream_status, null);
});

test('FastAPI 401 logs auth code and preserves 502 fallback', async () => {
  let fetchOptions;
  const { response, logs } = await invokeController({
    fetchImpl: async (_url, options) => {
      fetchOptions = options;
      return makeResponse(401, {
        success: false,
        reply: 'Denied',
        intent: 'AUTH.REQUIRED',
        quick_replies: [],
      });
    },
  });

  assert.equal(response.statusCode, 502);
  const record = diagnosticRecord(logs, 'CHAT_UPSTREAM_AUTH_ERROR');
  assert.equal(record.upstream_status, 401);
  assert.equal(record.content_type, 'application/json');
  assert.equal(
    fetchOptions.headers['X-Correlation-ID'],
    response.headers['x-correlation-id'],
  );
});

test('unforwarded upstream HTTP status logs HTTP error code', async () => {
  const { response, logs } = await invokeController({
    fetchImpl: async () => makeResponse(403, {
      success: false,
      reply: 'Denied',
      intent: 'CHAT.ERROR',
      quick_replies: [],
    }),
  });

  assert.equal(response.statusCode, 502);
  assert.equal(
    diagnosticRecord(logs, 'CHAT_UPSTREAM_HTTP_ERROR').upstream_status,
    403,
  );
});

test('invalid upstream JSON logs a distinct code', async () => {
  const { response, logs } = await invokeController({
    fetchImpl: async () => ({
      ...makeResponse(200, null),
      async json() {
        throw new SyntaxError('PRIVATE_RESPONSE_BODY');
      },
    }),
  });

  assert.equal(response.statusCode, 502);
  const record = diagnosticRecord(logs, 'CHAT_UPSTREAM_INVALID_JSON');
  assert.equal(record.error_name, 'SyntaxError');
  assert.equal(record.upstream_status, 200);
});

test('invalid chat response contract logs a distinct code', async () => {
  const { response, logs } = await invokeController({
    fetchImpl: async () => makeResponse(
      200,
      {
        success: true,
        intent: 'PRODUCT.SEARCH',
        quick_replies: [],
      },
      'application/json\r\nPRIVATE_RESPONSE_BODY',
    ),
  });

  assert.equal(response.statusCode, 502);
  const record = diagnosticRecord(logs, 'CHAT_UPSTREAM_INVALID_RESPONSE');
  assert.equal(record.upstream_status, 200);
  assert.equal(record.content_type, null);
});

test('fetch timeout is distinguished from a network failure', async () => {
  const timeoutError = new Error('PRIVATE_RESPONSE_BODY');
  timeoutError.name = 'TimeoutError';
  const { response, logs } = await invokeController({
    fetchImpl: async () => {
      throw timeoutError;
    },
  });

  assert.equal(response.statusCode, 502);
  const record = diagnosticRecord(logs, 'CHAT_UPSTREAM_TIMEOUT');
  assert.equal(record.error_name, 'TimeoutError');
  assert.equal(record.upstream_status, null);
});

test('body-read timeout is not misclassified as invalid JSON', async () => {
  const timeoutError = new Error('PRIVATE_RESPONSE_BODY');
  timeoutError.name = 'TimeoutError';
  const { response, logs } = await invokeController({
    fetchImpl: async () => ({
      ...makeResponse(200, null),
      async json() {
        throw timeoutError;
      },
    }),
  });

  assert.equal(response.statusCode, 502);
  const record = diagnosticRecord(logs, 'CHAT_UPSTREAM_TIMEOUT');
  assert.equal(record.error_name, 'TimeoutError');
  assert.equal(record.upstream_status, 200);
});

test('network failures log only allowlisted cause codes', async () => {
  const networkError = new TypeError('PRIVATE_RESPONSE_BODY');
  networkError.cause = { code: 'ECONNREFUSED' };
  const { response, logs } = await invokeController({
    fetchImpl: async () => {
      throw networkError;
    },
  });

  assert.equal(response.statusCode, 502);
  const record = diagnosticRecord(logs, 'CHAT_UPSTREAM_NETWORK_ERROR');
  assert.equal(record.error_name, 'TypeError');
  assert.equal(record.error_code, 'ECONNREFUSED');
});

test('unexpected fetch failures use a safe unexpected-error diagnostic', async () => {
  const unexpectedError = new Error('PRIVATE_RESPONSE_BODY');
  unexpectedError.code = 'PRIVATE_ERROR_CODE';
  const { response, logs } = await invokeController({
    fetchImpl: async () => {
      throw unexpectedError;
    },
  });

  assert.equal(response.statusCode, 502);
  const record = diagnosticRecord(logs, 'CHAT_CONTROLLER_UNEXPECTED_ERROR');
  assert.equal(record.error_name, 'Error');
  assert.equal(record.error_code, null);
});

test('correlation ID is generated server-side, forwarded, and returned', async () => {
  let fetchOptions;
  const { response } = await invokeController({
    fetchImpl: async (_url, options) => {
      fetchOptions = options;
      return makeResponse(200, {
        success: true,
        reply: 'OK',
        intent: 'PRODUCT.SEARCH',
        quick_replies: [],
      });
    },
  });

  const correlationId = response.headers['x-correlation-id'];
  assert.match(
    correlationId,
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );
  assert.notEqual(
    correlationId,
    makeRequest().headers['x-correlation-id'],
  );
  assert.equal(fetchOptions.headers['X-Correlation-ID'], correlationId);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, {
    success: true,
    reply: 'OK',
    intent: 'PRODUCT.SEARCH',
    quick_replies: [],
  });
});

test('diagnostic logs contain no secret, token, message, identity, or body', async () => {
  const { response, logs } = await invokeController({
    fetchImpl: async () => {
      throw new Error(PRIVATE_VALUES[5]);
    },
  });

  assert.equal(response.statusCode, 502);
  const record = diagnosticRecord(logs, 'CHAT_CONTROLLER_UNEXPECTED_ERROR');
  const serializedRecord = JSON.stringify(record);
  for (const privateValue of PRIVATE_VALUES) {
    assert.equal(serializedRecord.includes(privateValue), false);
  }
  assert.equal(serializedRecord.includes('73194'), false);
});
