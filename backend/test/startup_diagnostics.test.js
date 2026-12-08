const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { logExpressStartupDiagnostic } = require('../utils/startupDiagnostics');

const STARTUP_CWD = 'C:\\hoogi\\backend';
const PRIVATE_SECRET = 'PRIVATE_INTERNAL_SECRET';
const PRIVATE_DOTENV_VALUE = 'PRIVATE_DOTENV_VALUE';

function runDiagnostic(env, dotenvLoadSucceeded = true) {
  const logs = [];
  const record = logExpressStartupDiagnostic({
    cwd: STARTUP_CWD,
    env,
    dotenvLoadSucceeded,
    existsSync: () => true,
    log: (line) => logs.push(line),
  });

  assert.equal(logs.length, 1);
  return { logs, record };
}

test('startup diagnostic reports missing, empty, and whitespace secrets as unconfigured', () => {
  for (const env of [
    {},
    { CHATBOT_INTERNAL_SECRET: '' },
    { CHATBOT_INTERNAL_SECRET: ' \t ' },
  ]) {
    const { record } = runDiagnostic(env);
    assert.equal(record.chatbot_internal_secret_configured, false);
    assert.equal(record.diagnostic_code, 'EXPRESS_STARTUP_CONFIG');
  }
});

test('startup diagnostic reports configured secret without logging dotenv values', () => {
  const { logs, record } = runDiagnostic({
    CHATBOT_INTERNAL_SECRET: PRIVATE_SECRET,
  });
  const serializedRecord = JSON.stringify(record);

  assert.equal(record.service, 'express');
  assert.equal(record.cwd, STARTUP_CWD);
  assert.equal(
    record.dotenv_path,
    path.resolve(STARTUP_CWD, '.env'),
  );
  assert.equal(record.dotenv_file_exists, true);
  assert.equal(record.chatbot_internal_secret_configured, true);
  assert.equal(record.dotenv_load_succeeded, true);
  assert.deepEqual(Object.keys(record).sort(), [
    'chatbot_internal_secret_configured',
    'cwd',
    'diagnostic_code',
    'dotenv_file_exists',
    'dotenv_load_succeeded',
    'dotenv_path',
    'service',
  ]);
  assert.equal(serializedRecord.includes(PRIVATE_SECRET), false);
  assert.equal(serializedRecord.includes(PRIVATE_DOTENV_VALUE), false);
  assert.equal(logs[0].includes(PRIVATE_SECRET), false);
  assert.equal(logs[0].includes(PRIVATE_DOTENV_VALUE), false);
  assert.equal(logs[0].includes('"parsed"'), false);
});

test('startup diagnostic reports dotenv load failure without exposing its error', () => {
  const { logs, record } = runDiagnostic(
    { CHATBOT_INTERNAL_SECRET: PRIVATE_SECRET },
    false,
  );

  assert.equal(record.dotenv_load_succeeded, false);
  assert.equal(logs[0].includes(PRIVATE_SECRET), false);
});
