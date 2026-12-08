const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');
const { once } = require('node:events');
const { after, before, test } = require('node:test');

const dotenv = require('dotenv');
const originalDotenvConfig = dotenv.config;
dotenv.config = () => ({});
const pool = require('../db');
const chatbotRoutes = require('../routes/users/Chatbot_Route');
dotenv.config = originalDotenvConfig;

const originalPoolQuery = pool.query;
const originalJwtSecret = process.env.JWT_SECRET;
const originalInternalSecret = process.env.CHATBOT_INTERNAL_SECRET;
const jwtSecret = crypto.randomBytes(32).toString('hex');

function createToken(accountId) {
  const header = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
  ).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: accountId,
      exp: Math.floor(Date.now() / 1000) + 60,
    }),
  ).toString('base64url');
  const unsignedToken = `${header}.${payload}`;
  const signature = crypto
    .createHmac('sha256', jwtSecret)
    .update(unsignedToken)
    .digest('base64url');
  return `${unsignedToken}.${signature}`;
}

before(() => {
  process.env.JWT_SECRET = jwtSecret;
  process.env.CHATBOT_INTERNAL_SECRET = crypto.randomBytes(32).toString('hex');
});

after(() => {
  pool.query = originalPoolQuery;
  for (const [name, value] of [
    ['JWT_SECRET', originalJwtSecret],
    ['CHATBOT_INTERNAL_SECRET', originalInternalSecret],
  ]) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

test('chat authentication precedes parsing and parser failures stay in chat contract', async (context) => {
  let databaseCalls = 0;
  let lastQuery;
  pool.query = async (query) => {
    databaseCalls += 1;
    lastQuery = query;
    return {
      rows: [{
        account_id: 731,
        username: 'test-user',
        fullname: 'Test User',
        email: null,
        phone: null,
      }],
    };
  };

  const app = express();
  app.use('/api/chatbot', chatbotRoutes);
  app.use(express.json({ limit: '100kb' }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}/api/chatbot/chat`;

  const unauthenticated = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{malformed',
  });
  assert.equal(unauthenticated.status, 401);
  assert.deepEqual(Object.keys(await unauthenticated.json()).sort(), [
    'intent',
    'quick_replies',
    'reply',
    'success',
  ]);
  assert.equal(databaseCalls, 0);

  const authorization = `Bearer ${createToken(731)}`;
  const malformed = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
    },
    body: '{malformed',
  });
  assert.equal(malformed.status, 400);
  assert.deepEqual(Object.keys(await malformed.json()).sort(), [
    'intent',
    'quick_replies',
    'reply',
    'success',
  ]);
  assert.equal(databaseCalls, 1);
  assert.equal(lastQuery.query_timeout, 8000);
  assert.equal(pool.options.connectionTimeoutMillis, 8000);

  const unsupportedContentType = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Type': 'text/plain',
    },
    body: 'not JSON',
  });
  assert.equal(unsupportedContentType.status, 400);
  assert.deepEqual(Object.keys(await unsupportedContentType.json()).sort(), [
    'intent',
    'quick_replies',
    'reply',
    'success',
  ]);
  assert.equal(databaseCalls, 2);

  const oversized = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message: 'x'.repeat(101 * 1024) }),
  });
  assert.equal(oversized.status, 413);
  assert.deepEqual(Object.keys(await oversized.json()).sort(), [
    'intent',
    'quick_replies',
    'reply',
    'success',
  ]);
  assert.equal(databaseCalls, 3);
});
