const { Router } = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const Joi = require('joi');
const validate = require('../middleware/validate');
const schemas = require('../schemas');
const jwt = require('../utils/jwt');
const { userSelect } = require('../post-data');

const password = Joi.string().min(8).max(72).custom((value, helpers) =>
  Buffer.byteLength(value) <= 72 ? value : helpers.error('string.max', { limit: 72 }));
const register = schemas.userCreate.append({ password: password.required() });
const login = Joi.object({
  email: Joi.string().trim().lowercase().email({ tlds: { allow: false } }).max(254).required(),
  password: password.required(),
}).required();
const cookieName = 'refreshToken';
const cookie = {
  httpOnly: true, sameSite: 'strict', path: '/auth',
  secure: process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production',
};

module.exports = (prisma, auth, { loginStore } = {}) => {
  const router = Router();

  function sendToken(res, user, refresh) {
    res.cookie(cookieName, refresh.token, { ...cookie, maxAge: jwt.refreshSeconds * 1000 });
    res.json({ accessToken: jwt.access(user.id), tokenType: 'Bearer' });
  }

  function refreshClaims(req) {
    try {
      return jwt.verify(req.cookies[cookieName], 'refresh');
    } catch {
      return null;
    }
  }

  router.post('/register', validate(register), async (req, res) => {
    const { password, ...data } = req.input;
    const user = await prisma.user.create({
      data: { ...data, passwordHash: await bcrypt.hash(password, 12) }, select: userSelect,
    });
    res.status(201).json(user);
  });

  router.post('/login', rateLimit({
    limit: 10, windowMs: 15 * 60_000, standardHeaders: 'draft-7', legacyHeaders: false,
    ...(loginStore ? { store: loginStore } : {}),
    message: { error: 'Слишком много попыток входа' },
  }), validate(login), async (req, res) => {
    const user = await prisma.user.findUnique({ where: { email: req.input.email } });
    if (!user || !(await bcrypt.compare(req.input.password, user.passwordHash))) {
      return res.status(401).json({ error: 'Неверный email или пароль' });
    }
    const refresh = jwt.newRefresh(user.id);
    await prisma.$transaction([
      prisma.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } }),
      prisma.session.create({ data: refresh.record }),
    ]);
    sendToken(res, user, refresh);
  });

  router.post('/refresh', async (req, res) => {
    const old = refreshClaims(req);
    if (!old) return res.status(401).json({ error: 'Недействительный refresh-токен' });
    const userId = Number(old.sub);
    const refresh = jwt.newRefresh(userId);
    const rotated = await prisma.$transaction(async tx => {
      const removed = await tx.session.deleteMany({
        where: { id: old.jti, userId, expiresAt: { gt: new Date() } },
      });
      if (!removed.count) return false;
      await tx.session.create({ data: refresh.record });
      return true;
    });
    if (!rotated) return res.status(401).json({ error: 'Недействительный refresh-токен' });
    sendToken(res, { id: userId }, refresh);
  });

  router.post('/logout', async (req, res) => {
    const old = refreshClaims(req);
    if (old) await prisma.session.deleteMany({ where: { id: old.jti, userId: Number(old.sub) } });
    res.clearCookie(cookieName, cookie).sendStatus(204);
  });
  router.get('/me', auth, (req, res) => res.json(req.user));
  return router;
};
