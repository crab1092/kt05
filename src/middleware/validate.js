module.exports = (schema, source = 'body', key = 'input') => (req, res, next) => {
  const { value, error } = schema.validate(req[source], { abortEarly: false });
  if (error) {
    return res.status(400).json({
      error: 'Ошибка валидации',
      details: error.details.map(item => ({ field: item.path.join('.'), message: item.message })),
    });
  }
  req[key] = value;
  next();
};
