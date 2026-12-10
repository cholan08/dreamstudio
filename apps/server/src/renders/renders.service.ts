import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  renderSchema,
  type CurrentUser,
  type RenderRecord,
  type RenderSettings,
  type VideoSettings,
} from '@dreamstudio/shared';
import type { Prisma, Render } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { RangeRequest } from '../storage/byte-range';
import { StorageService } from '../storage/storage.service';

export interface UploadedMedia {
  mimetype: string;
  buffer: Buffer;
}

const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
const isPng = (bytes: Uint8Array) =>
  bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
/** MP4 files start with a box whose type is "ftyp" (bytes 4–7). */
const isMp4 = (bytes: Uint8Array) =>
  bytes.length > 12 && String.fromCharCode(...bytes.subarray(4, 8)) === 'ftyp';

const EXTENSIONS = { jpeg: 'jpg', png: 'png', mp4: 'mp4' } as const;
const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  mp4: 'video/mp4',
};
type MediaFormat = keyof typeof EXTENSIONS;

type RenderWithVersion = Render & { import: { version: number } };

function toRecord(render: RenderWithVersion): RenderRecord {
  return renderSchema.parse({
    id: render.id,
    importId: render.importId,
    version: render.import.version,
    type: render.type,
    width: render.width,
    height: render.height,
    format: render.format,
    settings: render.settings,
    createdByName: render.createdByName,
    createdAt: render.createdAt.toISOString(),
  });
}

/** "Kitchen Smith v2 2026-11-30.jpg" — safe on every system. */
function downloadName(projectName: string, version: number, createdAt: Date, extension: string) {
  const base = `${projectName} v${version} ${createdAt.toISOString().slice(0, 10)}`
    .replace(/[^\p{L}\p{N} ._-]+/gu, '')
    .trim();
  return `${base || 'render'}.${extension}`;
}

/** Images and videos made in the designer's browser; the server only stores them. */
@Injectable()
export class RendersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** All images and videos of a project (every version), newest first. */
  async list(companyId: string, projectId: string): Promise<RenderRecord[]> {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, companyId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found.');
    const renders = await this.prisma.render.findMany({
      where: { import: { projectId } },
      include: { import: { select: { version: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return renders.map(toRecord);
  }

  createImage(
    user: CurrentUser,
    importId: string,
    settings: RenderSettings,
    file: UploadedMedia | undefined,
    thumbnail: UploadedMedia | undefined,
  ): Promise<RenderRecord> {
    if (!file) throw new BadRequestException('The image is missing.');
    const fileOk = settings.format === 'png' ? isPng(file.buffer) : isJpeg(file.buffer);
    if (!fileOk) {
      throw new BadRequestException(`The image is not a ${settings.format.toUpperCase()} file.`);
    }
    return this.store(user, importId, 'IMAGE', settings.format, settings, file, thumbnail);
  }

  createVideo(
    user: CurrentUser,
    importId: string,
    settings: VideoSettings,
    file: UploadedMedia | undefined,
    thumbnail: UploadedMedia | undefined,
  ): Promise<RenderRecord> {
    if (!file) throw new BadRequestException('The video is missing.');
    if (!isMp4(file.buffer)) throw new BadRequestException('The video is not an MP4 file.');
    return this.store(user, importId, 'VIDEO', 'mp4', settings, file, thumbnail);
  }

  private async store(
    user: CurrentUser,
    importId: string,
    type: 'IMAGE' | 'VIDEO',
    format: MediaFormat,
    settings: RenderSettings | VideoSettings,
    file: UploadedMedia,
    thumbnail: UploadedMedia | undefined,
  ): Promise<RenderRecord> {
    const found = await this.prisma.import.findFirst({
      where: { id: importId, status: 'READY', project: { companyId: user.companyId } },
      select: { id: true },
    });
    if (!found) throw new NotFoundException('Import not found.');
    if (thumbnail && !isJpeg(thumbnail.buffer)) {
      throw new BadRequestException('The preview must be a JPEG image.');
    }

    const render = await this.prisma.render.create({
      data: {
        importId,
        type,
        format,
        width: settings.width,
        height: settings.height,
        settings: settings as unknown as Prisma.InputJsonValue,
        fileKey: '',
        createdById: user.id,
        createdByName: user.name,
      },
    });
    const name = type === 'VIDEO' ? 'video' : 'image';
    const fileKey = `renders/${render.id}/${name}.${EXTENSIONS[format]}`;
    const thumbnailKey = thumbnail ? `renders/${render.id}/thumbnail.jpg` : null;
    try {
      await this.storage.put(fileKey, file.buffer);
      if (thumbnail && thumbnailKey) await this.storage.put(thumbnailKey, thumbnail.buffer);
    } catch (error) {
      await this.prisma.render.delete({ where: { id: render.id } });
      throw error;
    }
    const saved = await this.prisma.render.update({
      where: { id: render.id },
      data: { fileKey, thumbnailKey },
      include: { import: { select: { version: true } } },
    });
    return toRecord(saved);
  }

  /** A saved image's file and its preview (for AI upscaling). Not for videos. */
  async readImage(companyId: string, id: string) {
    const render = await this.findOwned(companyId, id);
    if (render.type !== 'IMAGE') throw new BadRequestException('Only images can be upscaled.');
    const bytes = await this.readAll(render.fileKey);
    if (!bytes) throw new NotFoundException('The image file is missing.');
    const thumbnail = render.thumbnailKey ? await this.readAll(render.thumbnailKey) : null;
    return { render, bytes, thumbnail };
  }

  /**
   * Saves a new image made from another one (AI upscaling): same version and settings, the new
   * size, `upscaledFrom` = the source, and a copy of its preview.
   */
  async storeDerived(
    source: Render,
    userId: string | null,
    bytes: Buffer,
    size: { width: number; height: number },
    thumbnail: Buffer | null,
  ): Promise<RenderRecord> {
    const format: MediaFormat | null = isPng(bytes) ? 'png' : isJpeg(bytes) ? 'jpeg' : null;
    if (!format) throw new BadRequestException('The upscaled image is not a JPEG or PNG file.');
    const user = userId
      ? await this.prisma.user.findUnique({
          where: { id: userId },
          select: { id: true, name: true },
        })
      : null;
    const settings = {
      ...(source.settings as unknown as RenderSettings),
      size: '4k',
      format,
      width: size.width,
      height: size.height,
      upscaledFrom: source.id,
    } satisfies RenderSettings;
    const render = await this.prisma.render.create({
      data: {
        importId: source.importId,
        type: 'IMAGE',
        format,
        width: size.width,
        height: size.height,
        settings: settings as unknown as Prisma.InputJsonValue,
        fileKey: '',
        createdById: user?.id ?? null,
        createdByName: user?.name ?? source.createdByName,
      },
    });
    const fileKey = `renders/${render.id}/image.${EXTENSIONS[format]}`;
    const thumbnailKey = thumbnail ? `renders/${render.id}/thumbnail.jpg` : null;
    try {
      await this.storage.put(fileKey, bytes);
      if (thumbnail && thumbnailKey) await this.storage.put(thumbnailKey, thumbnail);
    } catch (error) {
      await this.prisma.render.delete({ where: { id: render.id } });
      throw error;
    }
    const saved = await this.prisma.render.update({
      where: { id: render.id },
      data: { fileKey, thumbnailKey },
      include: { import: { select: { version: true } } },
    });
    return toRecord(saved);
  }

  private async readAll(key: string): Promise<Buffer | null> {
    const file = await this.storage.openStream(key);
    if (!file) return null;
    const chunks: Buffer[] = [];
    for await (const chunk of file.stream) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  }

  async open(
    companyId: string,
    id: string,
    what: 'file' | 'thumbnail',
    range?: RangeRequest | null,
  ) {
    const render = await this.findOwned(companyId, id);
    const key = what === 'file' ? render.fileKey : render.thumbnailKey;
    if (!key) throw new NotFoundException('Not found.');
    const file = await this.storage.openStream(key, range ?? undefined);
    if (!file) throw new NotFoundException('The file is missing.');
    const extension = key.split('.').pop() ?? '';
    return {
      ...file,
      contentType: CONTENT_TYPES[extension] ?? 'application/octet-stream',
      fileName: downloadName(
        render.import.project.name,
        render.import.version,
        render.createdAt,
        extension,
      ),
    };
  }

  async remove(companyId: string, id: string): Promise<void> {
    const render = await this.findOwned(companyId, id);
    await this.prisma.render.delete({ where: { id: render.id } });
    await this.storage.remove(render.fileKey);
    if (render.thumbnailKey) await this.storage.remove(render.thumbnailKey);
  }

  private async findOwned(companyId: string, id: string) {
    const render = await this.prisma.render.findFirst({
      where: { id, import: { project: { companyId } } },
      include: { import: { select: { version: true, project: { select: { name: true } } } } },
    });
    if (!render || !render.fileKey) throw new NotFoundException('Not found.');
    return render;
  }
}
