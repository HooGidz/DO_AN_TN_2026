const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);
const passwordHashPrefix = 'scrypt';
const tokenLifetimeSeconds = 8 * 60 * 60;

const getTokenSecret = () => process.env.JWT_SECRET || process.env.DB_PASSWORD;

const hashPassword = async (password) => {
  const salt = crypto.randomBytes(16);
  const derivedKey = await scrypt(password, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `${passwordHashPrefix}$16384$8$1$${salt.toString('base64url')}$${derivedKey.toString('base64url')}`;
};

const safeEqual = (left, right) => left.length === right.length && crypto.timingSafeEqual(left, right);

const verifyPassword = async (password, storedPassword) => {
  if (typeof storedPassword !== 'string') return { valid: false, needsRehash: false };
  const parts = storedPassword.split('$');
  if (parts.length === 6 && parts[0] === passwordHashPrefix) {
    const [, cost, blockSize, parallelization, saltValue, hashValue] = parts;
    const salt = Buffer.from(saltValue, 'base64url');
    const expected = Buffer.from(hashValue, 'base64url');
    const actual = await scrypt(password, salt, expected.length, {
      N: Number(cost),
      r: Number(blockSize),
      p: Number(parallelization),
      maxmem: 64 * 1024 * 1024,
    });
    return { valid: safeEqual(actual, expected), needsRehash: false };
  }

  const submittedDigest = crypto.createHash('sha256').update(password).digest();
  const storedDigest = crypto.createHash('sha256').update(storedPassword).digest();
  return { valid: safeEqual(submittedDigest, storedDigest), needsRehash: true };
};

const signToken = (accountId) => {
  const secret = getTokenSecret();
  if (!secret) throw new Error('JWT_SECRET or DB_PASSWORD must be configured');
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: accountId, iat: issuedAt, exp: issuedAt + tokenLifetimeSeconds })).toString('base64url');
  const unsignedToken = `${header}.${payload}`;
  const signature = crypto.createHmac('sha256', secret).update(unsignedToken).digest('base64url');
  return `${unsignedToken}.${signature}`;
};

const verifyToken = (token) => {
  const secret = getTokenSecret();
  if (!secret || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const [encodedHeader, encodedPayload, signature] = parts;
    const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (header.alg !== 'HS256' || !Number.isInteger(payload.sub) || !Number.isInteger(payload.exp)) return null;
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;

    const expectedSignature = crypto.createHmac('sha256', secret).update(`${encodedHeader}.${encodedPayload}`).digest();
    const suppliedSignature = Buffer.from(signature, 'base64url');
    if (!safeEqual(expectedSignature, suppliedSignature)) return null;
    return payload;
  } catch {
    return null;
  }
};

module.exports = { hashPassword, verifyPassword, signToken, verifyToken };
