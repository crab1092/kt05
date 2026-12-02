const bcrypt = require('bcryptjs');
const { prisma } = require('../src/config');
async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new Error('Укажите ADMIN_EMAIL и ADMIN_PASSWORD в окружении (8–72 байта)');
  }
  await prisma.user.upsert({
    where: { email },
    update: { role: 'ADMIN' },
    create: { email, name: 'Администратор', role: 'ADMIN', passwordHash: await bcrypt.hash(password, 12) },
  });
}
seedAdmin().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
