const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  after,
  before,
  beforeEach,
  test,
} = require('node:test');

const dotenv = require('dotenv');
const originalDotenvConfig = dotenv.config;
dotenv.config = () => ({});

const pool = require('../db');
const requireUser = require('../middleware/requireUser');
const { forwardChat } = require('../controllers/users/Chatbot_Controller');

dotenv.config = originalDotenvConfig;

const requireChatUser = requireUser.requireChatUser;
const originalPoolQuery = pool.query;
const originalJwtSecret = process.env.JWT_SECRET;
const originalInternalSecret = process.env.CHATBOT_INTERNAL_SECRET;
const originalAiServiceUrl = process.env.AI_SERVICE_URL;
const originalFetch = global.fetch;
let jwtSecret;
let internalSecret;

function createToken(secret, payload) {
  const header = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
  ).toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString(
    'base64url',
  );
  const unsignedToken = `${header}.${encodedPayload}`;
  const signature = crypto
    .createHmac('sha256', secret)
    .update(unsignedToken)
    .digest('base64url');
  return `${unsignedToken}.${signature}`;
}

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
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
}

function createRequest(authorization, body = {}) {
  return {
    body,
    user: undefined,
    get(name) {
      return name.toLowerCase() === 'authorization' ? authorization : undefined;
    },
  };
}

before(() => {
  jwtSecret = crypto.randomBytes(32).toString('hex');
  internalSecret = crypto.randomBytes(32).toString('hex');
  process.env.JWT_SECRET = jwtSecret;
  process.env.CHATBOT_INTERNAL_SECRET = internalSecret;
  process.env.AI_SERVICE_URL = 'http://ai-service.test';
});

beforeEach(() => {
  process.env.CHATBOT_INTERNAL_SECRET = internalSecret;
  process.env.AI_SERVICE_URL = 'http://ai-service.test';
  pool.query = async () => ({
    rows: [
      {
        account_id: 731,
        username: 'test-user',
        fullname: 'Test User',
        email: null,
        phone: null,
      },
    ],
  });
});

after(() => {
  pool.query = originalPoolQuery;
  global.fetch = originalFetch;
  for (const [name, value] of [
    ['JWT_SECRET', originalJwtSecret],
    ['CHATBOT_INTERNAL_SECRET', originalInternalSecret],
    ['AI_SERVICE_URL', originalAiServiceUrl],
  ]) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

test('missing Authorization is rejected before the next handler', async () => {
  const req = createRequest(undefined);
  const res = createResponse();
  let fetchCalled = false;
  global.fetch = async () => {
    fetchCalled = true;
    throw new Error('must not be called');
  };
  let databaseCalled = false;
  pool.query = async () => {
    databaseCalled = true;
    return { rows: [] };
  };

  await requireChatUser(req, res, () => forwardChat(req, res));

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.intent, 'AUTH.REQUIRED');
  assert.deepEqual(Object.keys(res.body).sort(), [
    'intent',
    'quick_replies',
    'reply',
    'success',
  ]);
  assert.equal(databaseCalled, false);
  assert.equal(fetchCalled, false);
});

test('empty Authorization is rejected', async () => {
  const req = createRequest('   ');
  const res = createResponse();
  let nextCalled = false;

  await requireChatUser(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.intent, 'AUTH.REQUIRED');
  assert.equal(nextCalled, false);
});

test('Bearer authorization with extra token fields is rejected', async () => {
  const token = createToken(jwtSecret, {
    sub: 731,
    exp: Math.floor(Date.now() / 1000) + 60,
  });
  const req = createRequest(`Bearer ${token} unexpected`);
  const res = createResponse();
  let nextCalled = false;

  await requireChatUser(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test('token with an invalid signature is rejected', async () => {
  const token = createToken(crypto.randomBytes(32).toString('hex'), {
    sub: 731,
    exp: Math.floor(Date.now() / 1000) + 60,
  });
  const req = createRequest(`Bearer ${token}`);
  const res = createResponse();
  let nextCalled = false;

  await requireChatUser(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test('expired token is rejected', async () => {
  const token = createToken(jwtSecret, {
    sub: 731,
    exp: Math.floor(Date.now() / 1000) - 1,
  });
  const req = createRequest(`Bearer ${token}`);
  const res = createResponse();
  let nextCalled = false;

  await requireChatUser(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test('inactive account is rejected after token verification', async () => {
  const token = createToken(jwtSecret, {
    sub: 731,
    exp: Math.floor(Date.now() / 1000) + 60,
  });
  pool.query = async () => ({ rows: [] });
  const req = createRequest(`Bearer ${token}`);
  const res = createResponse();
  let nextCalled = false;

  await requireChatUser(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});

test('valid JWT populates identity from the active database account', async () => {
  const token = createToken(jwtSecret, {
    sub: 731,
    exp: Math.floor(Date.now() / 1000) + 60,
  });
  const req = createRequest(`Bearer ${token}`, { customer_id: 9999 });
  const res = createResponse();
  let nextCalled = false;

  await requireChatUser(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 200);
  assert.equal(nextCalled, true);
  assert.equal(req.user.account_id, 731);
});

test('proxy forwards only the authenticated identity, not body identity', async () => {
  const token = createToken(jwtSecret, {
    sub: 731,
    exp: Math.floor(Date.now() / 1000) + 60,
  });
  const req = createRequest(`Bearer ${token}`, {
    message: 'Tìm serum',
    session_id: 'session-from-browser',
    customer_id: 9999,
    user_id: 8888,
  });
  const res = createResponse();
  let forwarded;
  global.fetch = async (url, options) => {
    forwarded = { url, options };
    return new Response(
      JSON.stringify({
        success: true,
        reply: 'mock reply',
        intent: 'PRODUCT.SEARCH',
        quick_replies: [],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  await requireChatUser(req, res, () => forwardChat(req, res));

  assert.equal(res.statusCode, 200);
  assert.deepEqual(Object.keys(res.body).sort(), [
    'intent',
    'quick_replies',
    'reply',
    'success',
  ]);
  assert.equal(
    forwarded.options.headers['X-Chatbot-Internal-Secret'],
    internalSecret,
  );
  assert.equal(forwarded.options.headers['X-Chatbot-User-Id'], '731');
  assert.equal(forwarded.options.headers.Authorization, `Bearer ${token}`);
  assert.deepEqual(JSON.parse(forwarded.options.body), {
    message: 'Tìm serum',
    session_id: 'session-from-browser',
  });
});

test('missing internal secret fails closed without calling AI service', async () => {
  const token = createToken(jwtSecret, {
    sub: 731,
    exp: Math.floor(Date.now() / 1000) + 60,
  });
  const req = createRequest(`Bearer ${token}`, {
    message: 'Tìm serum',
    session_id: 'session-from-browser',
  });
  const res = createResponse();
  let fetchCalled = false;
  global.fetch = async () => {
    fetchCalled = true;
    throw new Error('must not be called');
  };
  delete process.env.CHATBOT_INTERNAL_SECRET;

  await requireChatUser(req, res, () => forwardChat(req, res));

  assert.equal(res.statusCode, 503);
  assert.equal(fetchCalled, false);
});

test('upstream failures preserve the public chatbot response contract', async () => {
  const token = createToken(jwtSecret, {
    sub: 731,
    exp: Math.floor(Date.now() / 1000) + 60,
  });
  const req = createRequest(`Bearer ${token}`, {
    message: 'Tìm serum',
    session_id: 'session-from-browser',
  });
  const res = createResponse();
  global.fetch = async () =>
    new Response(JSON.stringify({ detail: 'internal failure' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });

  await requireChatUser(req, res, () => forwardChat(req, res));

  assert.equal(res.statusCode, 502);
  assert.deepEqual(Object.keys(res.body).sort(), [
    'intent',
    'quick_replies',
    'reply',
    'success',
  ]);
  assert.equal(res.body.success, false);
});

test('database unavailable response is forwarded with its safe status and contract', async () => {
  const token = createToken(jwtSecret, {
    sub: 731,
    exp: Math.floor(Date.now() / 1000) + 60,
  });
  const req = createRequest(`Bearer ${token}`, {
    message: 'Tìm serum',
    session_id: 'session-from-browser',
  });
  const res = createResponse();
  global.fetch = async () =>
    new Response(
      JSON.stringify({
        success: false,
        reply: 'Lịch sử trò chuyện hiện chưa thể truy cập.',
        intent: 'SERVICE.UNAVAILABLE',
        quick_replies: [],
      }),
      { status: 503, headers: { 'Content-Type': 'application/json' } },
    );

  await requireChatUser(req, res, () => forwardChat(req, res));

  assert.equal(res.statusCode, 503);
  assert.equal(res.body.intent, 'SERVICE.UNAVAILABLE');
  assert.deepEqual(Object.keys(res.body).sort(), [
    'intent',
    'quick_replies',
    'reply',
    'success',
  ]);
});

test('safe chatbot error envelopes retain their upstream server status', async () => {
  const token = createToken(jwtSecret, {
    sub: 731,
    exp: Math.floor(Date.now() / 1000) + 60,
  });
  const req = createRequest(`Bearer ${token}`, {
    message: 'Tìm serum',
    session_id: 'session-from-browser',
  });
  const res = createResponse();
  global.fetch = async () =>
    new Response(
      JSON.stringify({
        success: false,
        reply: 'Lịch sử trò chuyện hiện không thể xử lý.',
        intent: 'HISTORY.INVALID',
        quick_replies: [],
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );

  await requireChatUser(req, res, () => forwardChat(req, res));

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.intent, 'HISTORY.INVALID');
});
