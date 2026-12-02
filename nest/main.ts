import 'reflect-metadata';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Module, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { PostsModule } from './posts';

const express = require('express');
const cookieParser = require('cookie-parser');
const { prisma, port, host } = require('../src/config');
const { authMiddleware } = require('../src/middleware/auth');
const authRoutes = require('../src/routes/auth');
const errorHandler = require('../src/middleware/errorHandler');

@Catch()
class ApiErrorFilter implements ExceptionFilter {
  catch(error: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    const status = error instanceof HttpException ? error.getStatus() :
      ({ P2002: 409, P2003: 409, P2025: 404 } as Record<string, number>)[error?.code] || 500;
    if (status >= 500) console.error(error);
    res.status(status).json(error instanceof HttpException ? error.getResponse() :
      { error: status === 404 ? 'Запись не найдена' : status === 409 ? 'Конфликт данных' : 'Внутренняя ошибка сервера' });
  }
}

@Module({ imports: [PostsModule] })
class AppModule {}

async function main() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());
  app.use('/auth', authRoutes(prisma, authMiddleware(prisma)));
  app.use(errorHandler);
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  app.useGlobalFilters(new ApiErrorFilter());
  const document = new DocumentBuilder()
    .setTitle('Блог на NestJS')
    .setDescription('Операции с постами. Получите токен через POST /auth/login.')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, document));
  await app.listen(port, host);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
