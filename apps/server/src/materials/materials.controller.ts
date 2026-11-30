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
  materialInputSchema,
  textureMapKindSchema,
  type CurrentUser as CurrentUserData,
  type LibraryMaterial,
  type MaterialInput,
  type TextureMapKind,
} from '@dreamstudio/shared';
import { AdminOnly, CurrentUser } from '../auth/decorators';
import { MaterialsService, type UploadedTextures } from './materials.service';

const textureUpload = FileFieldsInterceptor(
  [
    { name: 'color', maxCount: 1 },
    { name: 'normal', maxCount: 1 },
    { name: 'roughness', maxCount: 1 },
  ],
  { limits: { fileSize: 25 * 1024 * 1024 } },
);

type TextureFiles = Partial<Record<TextureMapKind, Express.Multer.File[]>>;

/** Multipart: settings arrive as JSON in the `data` field, images in `color` / `normal` / `roughness`. */
function parseInput(data: unknown): MaterialInput {
  let json: unknown;
  try {
    json = JSON.parse(typeof data === 'string' ? data : '');
  } catch {
    throw new BadRequestException('Material settings are missing.');
  }
  const result = materialInputSchema.safeParse(json);
  if (!result.success) {
    throw new BadRequestException(result.error.issues.map((issue) => issue.message).join(' '));
  }
  return result.data;
}

function firstFiles(files: TextureFiles | undefined): UploadedTextures {
  return {
    color: files?.color?.[0],
    normal: files?.normal?.[0],
    roughness: files?.roughness?.[0],
  };
}

/** The company's material library. Everyone can browse; admins add and edit. */
@Controller('materials')
export class MaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  /** `GET /api/materials` — all materials, archived ones included (flagged). */
  @Get()
  list(@CurrentUser() user: CurrentUserData): Promise<LibraryMaterial[]> {
    return this.materials.list(user.companyId);
  }

  /** `POST /api/materials` — add a material. */
  @AdminOnly()
  @Post()
  @UseInterceptors(textureUpload)
  create(
    @CurrentUser() user: CurrentUserData,
    @Body('data') data: unknown,
    @UploadedFiles() files: TextureFiles | undefined,
  ): Promise<LibraryMaterial> {
    return this.materials.create(user.companyId, parseInput(data), firstFiles(files));
  }

  /** `PUT /api/materials/:id` — change settings, replace or remove texture images. */
  @AdminOnly()
  @Put(':id')
  @UseInterceptors(textureUpload)
  update(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('data') data: unknown,
    @UploadedFiles() files: TextureFiles | undefined,
  ): Promise<LibraryMaterial> {
    return this.materials.update(user.companyId, id, parseInput(data), firstFiles(files));
  }

  /** `GET /api/materials/:id/maps/:kind` — a texture image. */
  @Get(':id/maps/:kind')
  async map(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind') kind: string,
  ): Promise<StreamableFile> {
    const parsedKind = textureMapKindSchema.safeParse(kind);
    if (!parsedKind.success) throw new BadRequestException('Unknown texture type.');
    const file = await this.materials.openMap(user.companyId, id, parsedKind.data);
    return new StreamableFile(file.stream, { type: file.contentType, length: file.size });
  }
}
