const fs = require('node:fs');
const path = require('node:path');

const logExpressStartupDiagnostic = ({
  cwd = process.cwd(),
  env = process.env,
  dotenvLoadSucceeded,
  existsSync = fs.existsSync,
  log = console.info,
} = {}) => {
  const dotenvPath = path.resolve(cwd, '.env');
  const secret = env.CHATBOT_INTERNAL_SECRET;
  const record = {
    service: 'express',
    cwd,
    dotenv_path: dotenvPath,
    dotenv_file_exists: existsSync(dotenvPath),
    chatbot_internal_secret_configured:
      typeof secret === 'string' && secret.trim().length > 0,
    dotenv_load_succeeded: dotenvLoadSucceeded === true,
    diagnostic_code: 'EXPRESS_STARTUP_CONFIG',
  };

  log(JSON.stringify(record));
  return record;
};

module.exports = { logExpressStartupDiagnostic };
