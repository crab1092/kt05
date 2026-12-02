module.exports = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  const prismaStatus = { P2002: 409, P2003: 409, P2025: 404 }[error.code];
  const status = error.code === 'LIMIT_FILE_SIZE' ? 413 :
    error.name === 'MulterError' ? 400 : prismaStatus || error.status || 500;
  if (status >= 500 && process.env.NODE_ENV !== 'test') console.error(error);
  const message = {
    P2002: 'Запись с таким уникальным полем уже существует',
    P2003: 'Запись связана с другими данными',
    P2025: 'Запись не найдена',
    LIMIT_FILE_SIZE: 'Максимальный размер изображения — 2 МБ',
  }[error.code] || (status >= 500 ? 'Внутренняя ошибка сервера' : error.message);
  res.status(status).json({ error: message });
};
