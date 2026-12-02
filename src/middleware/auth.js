const jwt = require('../utils/jwt');
const { userSelect } = require('../post-data');

function bearerUser(prisma) {
  return async authorization => {
    const token = /^Bearer (\S+)$/i.exec(authorization || '')?.[1];
    if (!token) return null;
    let claims;
    try {
      claims = jwt.verify(token, 'access');
    } catch {
      return null;
    }
    return prisma.user.findUnique({ where: { id: Number(claims.sub) }, select: userSelect });
  };
}
function authMiddleware(prisma) {
  const lookup = bearerUser(prisma);
  return async (req, res, next) => {
    req.user = await lookup(req.get('authorization'));
    if (!req.user) return res.status(401).json({ error: 'Требуется действительный токен' });
    next();
  };
}
module.exports = { authMiddleware, bearerUser };
