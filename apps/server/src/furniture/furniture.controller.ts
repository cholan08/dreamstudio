import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  modelInputSchema,
  type CurrentUser as CurrentUserData,
  type LibraryModel,
  type ModelInput,
} from '@dreamstudio/shared';
import { AdminOnly, CurrentUser } from '../auth/decorators';
import { FurnitureService } from './furniture.service';

const modelUpload = FileFieldsInterceptor(
  [
    { name: 'file', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ],
  { limits: { fileSize: 60 * 1024 * 1024 } },
);

type ModelFiles = Partial<Record<'file' | 'thumbnail', Express.Multer.File[]>>;

/** Multipart: settings arrive as JSON in the `data` field, the GLB in `file`, the image in `thumbnail`. */
function parseInput(data: unknown): ModelInput {
  let json: unknown;
  try {
    json = JSON.parse(typeof data === 'string' ? data : '');
  } catch {
    throw new BadRequestException('Model settings are missing.');
  }
  const result = modelInputSchema.safeParse(json);
  if (!result.success) {
    throw new BadRequestException(result.error.issues.map((issue) => issue.message).join(' '));
  }
  return result.data;
}

/** The company's furniture library (3D models). Everyone can browse; admins add and edit. */
@Controller('furniture')
export class FurnitureController {
  constructor(private readonly furniture: FurnitureService) {}

  /** `GET /api/furniture` — all models, archived ones included (flagged). */
  @Get()
  list(@CurrentUser() user: CurrentUserData): Promise<LibraryModel[]> {
    return this.furniture.list(user.companyId);
  }

  /** `POST /api/furniture` — add a model (GLB + optional thumbnail). */
  @AdminOnly()
  @Post()
  @UseInterceptors(modelUpload)
  create(
    @CurrentUser() user: CurrentUserData,
    @Body('data') data: unknown,
    @UploadedFiles() files: ModelFiles | undefined,
  ): Promise<LibraryModel> {
    return this.furniture.create(
      user.companyId,
      parseInput(data),
      files?.file?.[0],
      files?.thumbnail?.[0],
    );
  }

  /** `PUT /api/furniture/:id` — change settings, replace the GLB or thumbnail. */
  @AdminOnly()
  @Put(':id')
  @UseInterceptors(modelUpload)
  update(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('data') data: unknown,
    @UploadedFiles() files: ModelFiles | undefined,
  ): Promise<LibraryModel> {
    return this.furniture.update(
      user.companyId,
      id,
      parseInput(data),
      files?.file?.[0],
      files?.thumbnail?.[0],
    );
  }

  /** `GET /api/furniture/:id/file` — the GLB. */
  @Get(':id/file')
  async file(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const file = await this.furniture.open(user.companyId, id, 'file');
    return new StreamableFile(file.stream, { type: file.contentType, length: file.size });
  }

  /** `GET /api/furniture/:id/thumbnail` — the preview image. */
  @Get(':id/thumbnail')
  async thumbnail(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const file = await this.furniture.open(user.companyId, id, 'thumbnail');
    return new StreamableFile(file.stream, { type: file.contentType, length: file.size });
  }
}
