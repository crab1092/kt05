const jwt = require('jsonwebtoken');
const { randomBytes, randomUUID } = require('node:crypto');

const configured = name => {
  const secret = process.env[name];
  if (secret && Buffer.byteLength(secret) >= 32) return secret;
  if (process.env.NODE_ENV === 'production') throw new Error(name + ' must contain at least 32 bytes');
  return randomBytes(48).toString('hex');
};
const accessSecret = configured('JWT_SECRET');
const refreshSecret = configured('REFRESH_SECRET');
const issuer = 'node-blog';
const refreshSeconds = 7 * 24 * 60 * 60;
const access = id => jwt.sign({ type: 'access' }, accessSecret, {
  subject: String(id), issuer, audience: 'blog-api', algorithm: 'HS256', expiresIn: '15m',
});
const newRefresh = id => {
  const jti = randomUUID();
  const token = jwt.sign({ type: 'refresh' }, refreshSecret, {
    subject: String(id), jwtid: jti, issuer, audience: 'blog-refresh', algorithm: 'HS256', expiresIn: refreshSeconds,
  });
  return { token, record: { id: jti, userId: id, expiresAt: new Date(Date.now() + refreshSeconds * 1000) } };
};
function verify(token, type) {
  const payload = jwt.verify(token, type === 'access' ? accessSecret : refreshSecret, {
    algorithms: ['HS256'], issuer, audience: type === 'access' ? 'blog-api' : 'blog-refresh',
  });
  if (payload.type !== type || !/^\d+$/.test(payload.sub)) throw new Error('Invalid token claims');
  return payload;
}
module.exports = { access, newRefresh, verify, refreshSeconds };
