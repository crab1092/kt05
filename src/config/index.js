require('dotenv').config({ quiet: true });
if (!process.env.DATABASE_URL) process.env.DATABASE_URL = 'file:./dev.db';
const { PrismaClient } = require('@prisma/client');
module.exports = {
  prisma: new PrismaClient(),
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '127.0.0.1',
};
