import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  MAX_RENDER_FILE_BYTES,
  MAX_VIDEO_FILE_BYTES,
  renderSettingsSchema,
  videoSettingsSchema,
  type CurrentUser as CurrentUserData,
  type RenderRecord,
} from '@dreamstudio/shared';
import type { Response } from 'express';
import type { ZodType } from 'zod';
import { CurrentUser } from '../auth/decorators';
import { parseRangeHeader } from '../storage/byte-range';
import { RATE_LIMITS } from '../common/rate-limit';
import { RendersService } from './renders.service';

const upload = (maxBytes: number) =>
  FileFieldsInterceptor(
    [
      { name: 'file', maxCount: 1 },
      { name: 'thumbnail', maxCount: 1 },
    ],
    { limits: { fileSize: maxBytes } },
  );

type RenderFiles = Partial<Record<'file' | 'thumbnail', Express.Multer.File[]>>;

function parseSettings<T>(data: unknown, schema: ZodType<T>): T {
  let json: unknown;
  try {
    json = JSON.parse(typeof data === 'string' ? data : '');
  } catch {
    throw new BadRequestException('Render settings are missing.');
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    throw new BadRequestException(result.error.issues.map((issue) => issue.message).join(' '));
  }
  return result.data;
}

/**
 * Photoreal images and walkthrough videos. They are made in the designer's browser; the server only stores them.
 * Everyone in the company can see, add, and delete them.
 */
@Controller()
export class RendersController {
  constructor(private readonly renders: RendersService) {}

  /** `GET /api/projects/:projectId/renders` — images of every version, newest first. */
  @Get('projects/:projectId/renders')
  list(
    @CurrentUser() user: CurrentUserData,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ): Promise<RenderRecord[]> {
    return this.renders.list(user.companyId, projectId);
  }

  /** `POST /api/imports/:importId/renders` — save an image (multipart: data, file, thumbnail). */
  @Throttle({ default: RATE_LIMITS.image })
  @Post('imports/:importId/renders')
  @UseInterceptors(upload(MAX_RENDER_FILE_BYTES))
  create(
    @CurrentUser() user: CurrentUserData,
    @Param('importId', ParseUUIDPipe) importId: string,
    @Body('data') data: unknown,
    @UploadedFiles() files: RenderFiles | undefined,
  ): Promise<RenderRecord> {
    return this.renders.createImage(
      user,
      importId,
      parseSettings(data, renderSettingsSchema),
      files?.file?.[0],
      files?.thumbnail?.[0],
    );
  }

  /** `POST /api/imports/:importId/videos` — save an MP4 (multipart: data, file, thumbnail). */
  @Throttle({ default: RATE_LIMITS.video })
  @Post('imports/:importId/videos')
  @UseInterceptors(upload(MAX_VIDEO_FILE_BYTES))
  createVideo(
    @CurrentUser() user: CurrentUserData,
    @Param('importId', ParseUUIDPipe) importId: string,
    @Body('data') data: unknown,
    @UploadedFiles() files: RenderFiles | undefined,
  ): Promise<RenderRecord> {
    return this.renders.createVideo(
      user,
      importId,
      parseSettings(data, videoSettingsSchema),
      files?.file?.[0],
      files?.thumbnail?.[0],
    );
  }

  /**
   * `GET /api/renders/:id/file` — the image or video; `?download=1` saves it with a readable name.
   * Answers byte ranges (206), so a video can be skipped forward / back in the browser.
   */
  @Get('renders/:id/file')
  async file(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) response: Response,
    @Query('download') download?: string,
    @Headers('range') range?: string,
  ): Promise<StreamableFile> {
    const file = await this.renders.open(user.companyId, id, 'file', parseRangeHeader(range));
    response.setHeader('Accept-Ranges', 'bytes');
    if (file.range) {
      response.status(206);
      response.setHeader(
        'Content-Range',
        `bytes ${file.range.start}-${file.range.end}/${file.size}`,
      );
    }
    return new StreamableFile(file.stream, {
      type: file.contentType,
      length: file.range ? file.range.end - file.range.start + 1 : file.size,
      disposition: `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    });
  }

  /** `GET /api/renders/:id/thumbnail` — small preview for the list. */
  @Get('renders/:id/thumbnail')
  async thumbnail(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const file = await this.renders.open(user.companyId, id, 'thumbnail');
    return new StreamableFile(file.stream, { type: file.contentType, length: file.size });
  }

  /** `DELETE /api/renders/:id` */
  @Delete('renders/:id')
  async remove(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ deleted: true }> {
    await this.renders.remove(user.companyId, id);
    return { deleted: true };
  }
}
