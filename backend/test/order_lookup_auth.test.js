const assert = require('node:assert/strict');
const { test } = require('node:test');

const dotenv = require('dotenv');
const originalDotenvConfig = dotenv.config;
dotenv.config = () => ({});

const pool = require('../db');
const requireUser = require('../middleware/requireUser');
const orderRoutes = require('../routes/users/Order_Route');
const { getOrderById } = require('../controllers/users/Order_Controller');

dotenv.config = originalDotenvConfig;

test('order detail route requires authenticated user middleware', () => {
  const layer = orderRoutes.stack.find(
    (entry) => entry.route && entry.route.path === '/:id' && entry.route.methods.get,
  );

  assert.ok(layer);
  assert.equal(layer.route.stack[0].handle, requireUser);
  assert.equal(layer.route.stack[1].handle, getOrderById);
});

test('order detail query is scoped to authenticated identity, not body identity', async () => {
  const originalQuery = pool.query;
  let capturedQuery;
  pool.query = async (sql, values) => {
    capturedQuery = { sql, values };
    return { rows: [] };
  };

  const req = {
    params: { id: '123' },
    user: {
      account_id: 22,
      phone: '222',
      email: 'user-b@example.test',
      username: 'user-b',
    },
    body: {
      account_id: 11,
      user_id: 11,
    },
  };
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  try {
    await getOrderById(req, res);
  } finally {
    pool.query = originalQuery;
  }

  assert.equal(res.statusCode, 404);
  assert.ok(capturedQuery.sql.includes('AND ('));
  assert.ok(capturedQuery.sql.includes('order_row.account_id = $4'));
  assert.ok(capturedQuery.sql.includes('order_row.phone = $5'));
  assert.ok(capturedQuery.sql.includes('order_row.createdby ILIKE $6'));
  assert.ok(capturedQuery.sql.includes('order_row.createdby ILIKE $7'));
  assert.deepEqual(capturedQuery.values.slice(3), [
    22,
    '222',
    'user-b@example.test',
    'user-b',
  ]);
});
