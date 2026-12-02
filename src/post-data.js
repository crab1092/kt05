const userSelect = { id: true, name: true, email: true, role: true, createdAt: true };
const postInclude = { author: { select: userSelect }, tags: { orderBy: { name: 'asc' } } };
const orderedPosts = [{ createdAt: 'desc' }, { id: 'desc' }];

function postData({ tags, ...data }, replace = false) {
  if (data.title !== undefined) data.titleKey = data.title.toLowerCase();
  if (tags !== undefined) {
    data.tags = {
      ...(replace ? { set: [] } : {}),
      connectOrCreate: tags.map(name => ({ where: { name }, create: { name } })),
    };
  }
  return data;
}

function postWhere({ search, published, authorId }) {
  return { ...(search ? { titleKey: { contains: search.toLowerCase() } } : {}), published, authorId };
}

function publicPost({ titleKey, ...post }) {
  return post;
}

function meta(total, page, limit) {
  return { total, page, limit, pages: Math.ceil(total / limit) };
}

module.exports = { userSelect, postInclude, orderedPosts, postData, postWhere, publicPost, meta };
