const Joi = require('joi');
const id = Joi.number().integer().min(1).max(2147483647);
const userFields = {
  email: Joi.string().trim().lowercase().email({ tlds: { allow: false } }).max(254),
  name: Joi.string().trim().min(1).max(100),
};
const postFields = {
  title: Joi.string().trim().min(1).max(200),
  content: Joi.string().max(20000).allow('', null),
  published: Joi.boolean(),
  tags: Joi.array().items(Joi.string().trim().lowercase().min(1).max(50)).unique().max(20),
};
const page = {
  page: Joi.number().integer().min(1).max(100000).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
};
module.exports = {
  id: Joi.object({ id: id.required() }),
  userCreate: Joi.object({ email: userFields.email.required(), name: userFields.name.required() }).required(),
  userUpdate: Joi.object(userFields).min(1).required(),
  userQuery: Joi.object({ ...page, search: Joi.string().trim().max(100) }),
  postCreate: Joi.object({ ...postFields, title: postFields.title.required(),
    published: postFields.published.default(false), authorId: id.required() }).required(),
  postUpdate: Joi.object(postFields).min(1).required(),
  postQuery: Joi.object({ ...page, search: Joi.string().trim().max(200), published: postFields.published, authorId: id }),
};
