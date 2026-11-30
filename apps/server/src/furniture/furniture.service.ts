import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ACCEPTED_THUMBNAIL_TYPES, type LibraryModel, type ModelInput } from '@dreamstudio/shared';
import type { FurnitureModel } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { isGlb, measureGlb } from './measure-glb';

export interface UploadedFile {
  mimetype: string;
  buffer: Buffer;
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const CONTENT_TYPES: Record<string, string> = {
  glb: 'model/gltf-binary',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export function toLibraryModel(model: FurnitureModel): LibraryModel {
  const { widthMm, heightMm, depthMm } = model;
  return {
    id: model.id,
    name: model.name,
    category: model.category,
    sizeMm:
      widthMm !== null && heightMm !== null && depthMm !== null
        ? [widthMm, heightMm, depthMm]
        : null,
    hasThumbnail: Boolean(model.thumbnailKey),
    source: model.source,
    license: model.license,
    archived: model.archived,
    updatedAt: model.updatedAt.toISOString(),
  };
}

@Injectable()
export class FurnitureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async list(companyId: string): Promise<LibraryModel[]> {
    const models = await this.prisma.furnitureModel.findMany({
      where: { companyId },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    return models.map(toLibraryModel);
  }

  async create(
    companyId: string,
    input: ModelInput,
    file: UploadedFile | undefined,
    thumbnail: UploadedFile | undefined,
  ): Promise<LibraryModel> {
    if (!file) throw new BadRequestException('Choose a 3D model file (.glb).');
    this.checkFiles(file, thumbnail);
    const size = await measureGlb(file.buffer);
    // Create first to get the ID for the storage keys.
    const model = await this.prisma.furnitureModel.create({
      data: {
        ...input,
        companyId,
        fileKey: '',
        widthMm: size?.[0] ?? null,
        heightMm: size?.[1] ?? null,
        depthMm: size?.[2] ?? null,
      },
    });
    return toLibraryModel(await this.storeFiles(model, file, thumbnail));
  }

  async update(
    companyId: string,
    id: string,
    input: ModelInput,
    file: UploadedFile | undefined,
    thumbnail: UploadedFile | undefined,
  ): Promise<LibraryModel> {
    this.checkFiles(file, thumbnail);
    const existing = await this.findOwned(companyId, id);
    const size = file ? await measureGlb(file.buffer) : undefined;
    const model = await this.prisma.furnitureModel.update({
      where: { id: existing.id },
      data: {
        ...input,
        ...(size !== undefined
          ? { widthMm: size?.[0] ?? null, heightMm: size?.[1] ?? null, depthMm: size?.[2] ?? null }
          : {}),
      },
    });
    return toLibraryModel(await this.storeFiles(model, file, thumbnail));
  }

  async open(companyId: string, id: string, what: 'file' | 'thumbnail') {
    const model = await this.findOwned(companyId, id);
    const key = what === 'file' ? model.fileKey : model.thumbnailKey;
    if (!key) throw new NotFoundException('Not found.');
    const file = await this.storage.openStream(key);
    if (!file) throw new NotFoundException('The file is missing.');
    const extension = key.split('.').pop() ?? '';
    return { ...file, contentType: CONTENT_TYPES[extension] ?? 'application/octet-stream' };
  }

  private async findOwned(companyId: string, id: string): Promise<FurnitureModel> {
    const model = await this.prisma.furnitureModel.findFirst({ where: { id, companyId } });
    if (!model) throw new NotFoundException('Model not found.');
    return model;
  }

  private checkFiles(file: UploadedFile | undefined, thumbnail: UploadedFile | undefined) {
    if (file && !isGlb(file.buffer)) {
      throw new BadRequestException('The model must be a binary glTF file (.glb).');
    }
    if (
      thumbnail &&
      !(ACCEPTED_THUMBNAIL_TYPES as readonly string[]).includes(thumbnail.mimetype)
    ) {
      throw new BadRequestException('The thumbnail must be JPG, PNG, or WebP.');
    }
  }

  /** Saves new files (new key per upload, so browsers never show a cached old file). */
  private async storeFiles(
    model: FurnitureModel,
    file: UploadedFile | undefined,
    thumbnail: UploadedFile | undefined,
  ): Promise<FurnitureModel> {
    const data: { fileKey?: string; thumbnailKey?: string } = {};
    const stamp = Date.now();
    if (file) {
      data.fileKey = `furniture/${model.id}/model-${stamp}.glb`;
      await this.storage.put(data.fileKey, file.buffer);
      if (model.fileKey) await this.storage.remove(model.fileKey);
    }
    if (thumbnail) {
      data.thumbnailKey = `furniture/${model.id}/thumbnail-${stamp}.${EXTENSIONS[thumbnail.mimetype]}`;
      await this.storage.put(data.thumbnailKey, thumbnail.buffer);
      if (model.thumbnailKey) await this.storage.remove(model.thumbnailKey);
    }
    if (Object.keys(data).length === 0) return model;
    return this.prisma.furnitureModel.update({ where: { id: model.id }, data });
  }
}
