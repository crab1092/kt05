import {
  Body, CanActivate, Controller, Delete, ExecutionContext, Get, HttpCode,
  Injectable, Module, NotFoundException, Param, ParseIntPipe, Patch, Post as HttpPost,
  Query, Req, ForbiddenException, UnauthorizedException, UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth, ApiBody, ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse,
  ApiOperation, ApiParam, ApiProperty, ApiPropertyOptional, ApiResponse, ApiTags,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsInt, IsString, Length,
  Max, MaxLength, Min, ValidateIf,
} from 'class-validator';
import type { Request } from 'express';

const { prisma } = require('../src/config');
const { bearerUser } = require('../src/middleware/auth');
const { postData, postWhere, postInclude, orderedPosts, publicPost, meta } = require('../src/post-data');

const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
const tagList = ({ value }: { value: unknown }) =>
  Array.isArray(value) ? value.map(tag => typeof tag === 'string' ? tag.trim().toLowerCase() : tag) : value;

class Author {
  @ApiProperty() id!: number;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: ['USER', 'MODERATOR', 'ADMIN'] }) role!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
class Tag {
  @ApiProperty() id!: number;
  @ApiProperty() name!: string;
}
export class Post {
  @ApiProperty() id!: number;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, nullable: true }) content!: string | null;
  @ApiProperty() published!: boolean;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty() authorId!: number;
  @ApiProperty({ type: Author }) author!: Author;
  @ApiProperty({ type: [Tag] }) tags!: Tag[];
}
class Meta {
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() limit!: number;
  @ApiProperty() pages!: number;
}
class PostPage {
  @ApiProperty({ type: [Post] }) data!: Post[];
  @ApiProperty({ type: Meta }) meta!: Meta;
}

export class UpdatePostDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 200 })
  @ValidateIf((_, v) => v !== undefined)
  @Transform(trim)
  @IsString()
  @Length(1, 200)
  title?: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 20000 })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsString()
  @MaxLength(20000)
  content?: string | null;

  @ApiPropertyOptional()
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  published?: boolean;

  @ApiPropertyOptional({ type: [String], maxItems: 20 })
  @ValidateIf((_, v) => v !== undefined)
  @Transform(tagList)
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsString({ each: true })
  @Length(1, 50, { each: true })
  tags?: string[];
}

export class CreatePostDto {
  @ApiProperty({ minLength: 1, maxLength: 200 })
  @Transform(trim)
  @IsString()
  @Length(1, 200)
  title!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 20000 })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsString()
  @MaxLength(20000)
  content?: string | null;

  @ApiPropertyOptional({ default: false })
  @IsBoolean()
  published = false;

  @ApiPropertyOptional({ type: [String], maxItems: 20 })
  @Transform(tagList)
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsString({ each: true })
  @Length(1, 50, { each: true })
  tags: string[] = [];
}

class PostQuery {
  @ApiPropertyOptional({ maximum: 100000, minimum: 1, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;

  @ApiPropertyOptional({ maximum: 100, minimum: 1, default: 10 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 10;

  @ApiPropertyOptional({ maxLength: 200 })
  @ValidateIf((_, v) => v !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  search?: string;

  @ApiPropertyOptional()
  @ValidateIf((_, v) => v !== undefined)
  @Transform(({ value }) => value === 'true' ? true : value === 'false' ? false : value)
  @IsBoolean()
  published?: boolean;

  @ApiPropertyOptional({ minimum: 1 })
  @ValidateIf((_, v) => v !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  authorId?: number;
}

type BlogUser = { id: number; role: 'USER' | 'MODERATOR' | 'ADMIN' };
type AuthRequest = Request & { user: BlogUser };

@Injectable()
class AuthGuard implements CanActivate {
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<AuthRequest>();
    const user = await bearerUser(prisma)(req.headers.authorization);
    if (!user) throw new UnauthorizedException('Требуется действительный токен');
    req.user = user;
    return true;
  }
}

@Injectable()
class PostsService {
  async list(input: PostQuery) {
    const { page, limit } = input;
    const where = postWhere(input);
    const [total, posts] = await prisma.$transaction([
      prisma.post.count({ where }),
      prisma.post.findMany({ where, orderBy: orderedPosts, include: postInclude, skip: (page - 1) * limit, take: limit }),
    ]);
    return { data: posts.map(publicPost), meta: meta(total, page, limit) };
  }

  async get(id: number) {
    const post = await prisma.post.findUnique({ where: { id }, include: postInclude });
    if (!post) throw new NotFoundException('Пост не найден');
    return publicPost(post);
  }

  async create(input: CreatePostDto, authorId: number) {
    return publicPost(await prisma.post.create({ data: { ...postData(input), authorId }, include: postInclude }));
  }

  async update(id: number, input: UpdatePostDto, user: BlogUser) {
    await this.mayChange(id, user);
    return publicPost(await prisma.post.update({ where: { id }, data: postData(input, true), include: postInclude }));
  }

  async remove(id: number, user: BlogUser) {
    await this.mayChange(id, user);
    await prisma.post.delete({ where: { id } });
  }

  private async mayChange(id: number, user: BlogUser) {
    const post = await this.get(id);
    if (user.role === 'USER' && post.authorId !== user.id) throw new ForbiddenException('Можно изменять только свои посты');
  }
}

@ApiTags('Posts')
@ApiResponse({ status: 400, description: 'Некорректные параметры или тело запроса' })
@Controller('api/posts')
class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Get()
  @ApiOperation({ summary: 'Список постов с фильтрацией и пагинацией' })
  @ApiOkResponse({ type: PostPage })
  list(@Query() input: PostQuery) { return this.posts.list(input); }

  @Get(':id')
  @ApiParam({ name: 'id', type: Number })
  @ApiOperation({ summary: 'Найти пост по ID' })
  @ApiOkResponse({ type: Post })
  @ApiResponse({ status: 404, description: 'Пост не найден' })
  get(@Param('id', ParseIntPipe) id: number) { return this.posts.get(id); }

  @HttpPost()
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Создать пост от имени текущего пользователя' })
  @ApiBody({ type: CreatePostDto })
  @ApiCreatedResponse({ type: Post })
  @ApiResponse({ status: 401, description: 'Требуется вход' })
  create(@Req() req: AuthRequest, @Body() input: CreatePostDto) { return this.posts.create(input, req.user.id); }

  @Patch(':id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id', type: Number })
  @ApiOperation({ summary: 'Изменить пост' })
  @ApiBody({ type: UpdatePostDto })
  @ApiOkResponse({ type: Post })
  @ApiResponse({ status: 401, description: 'Требуется вход' })
  @ApiResponse({ status: 403, description: 'Нет прав для этого поста' })
  @ApiResponse({ status: 404, description: 'Пост не найден' })
  update(@Param('id', ParseIntPipe) id: number, @Body() input: UpdatePostDto, @Req() req: AuthRequest) {
    return this.posts.update(id, input, req.user);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id', type: Number })
  @ApiOperation({ summary: 'Удалить пост' })
  @ApiNoContentResponse({ description: 'Пост удалён' })
  @ApiResponse({ status: 401, description: 'Требуется вход' })
  @ApiResponse({ status: 403, description: 'Нет прав для этого поста' })
  @ApiResponse({ status: 404, description: 'Пост не найден' })
  remove(@Param('id', ParseIntPipe) id: number, @Req() req: AuthRequest) { return this.posts.remove(id, req.user); }
}

@Module({ controllers: [PostsController], providers: [PostsService, AuthGuard] })
export class PostsModule {}

