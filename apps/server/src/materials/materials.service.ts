import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Readable } from 'node:stream';
import {
  normalizeDecorCode,
  ACCEPTED_TEXTURE_TYPES,
  TEXTURE_MAP_KINDS,
  type LibraryMaterial,
  type MaterialInput,
  type TextureMapKind,
} from '@dreamstudio/shared';
import type { Material } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

export interface UploadedTexture {
  mimetype: string;
  buffer: Buffer;
}
export type UploadedTextures = Partial<Record<TextureMapKind, UploadedTexture>>;

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** Material field holding each map's storage key. */
const MAP_FIELDS = {
  color: 'colorMap',
  normal: 'normalMap',
  roughness: 'roughnessMap',
} as const satisfies Record<TextureMapKind, keyof Material>;

/** Decor code in its normal form ("6467 SF"), brand trimmed; empty → null. */
function codeFields(input: Pick<MaterialInput, 'code' | 'brand'>) {
  return {
    code: input.code ? normalizeDecorCode(input.code) : null,
    brand: input.brand?.trim() || null,
  };
}

export function toLibraryMaterial(material: Material): LibraryMaterial {
  return {
    id: material.id,
    name: material.name,
    category: material.category,
    code: material.code,
    brand: material.brand,
    color: material.color,
    roughness: material.roughness,
    metalness: material.metalness,
    widthMm: material.widthMm,
    heightMm: material.heightMm,
    maps: {
      color: Boolean(material.colorMap),
      normal: Boolean(material.normalMap),
      roughness: Boolean(material.roughnessMap),
    },
    source: material.source,
    license: material.license,
    archived: material.archived,
    updatedAt: material.updatedAt.toISOString(),
  };
}

@Injectable()
export class MaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async list(companyId: string): Promise<LibraryMaterial[]> {
    const materials = await this.prisma.material.findMany({
      where: { companyId },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    return materials.map(toLibraryMaterial);
  }

  async create(companyId: string, input: MaterialInput, files: UploadedTextures) {
    this.checkFiles(files);
    const { removeMaps: _removeMaps, ...fields } = input;
    const material = await this.prisma.material.create({
      data: { ...fields, ...codeFields(input), companyId },
    });
    return toLibraryMaterial(await this.storeMaps(material, files, []));
  }

  async update(companyId: string, id: string, input: MaterialInput, files: UploadedTextures) {
    this.checkFiles(files);
    const existing = await this.findOwned(companyId, id);
    const { removeMaps, ...fields } = input;
    const material = await this.prisma.material.update({
      where: { id: existing.id },
      data: { ...fields, ...codeFields(input) },
    });
    return toLibraryMaterial(await this.storeMaps(material, files, removeMaps));
  }

  async openMap(companyId: string, id: string, kind: TextureMapKind) {
    const material = await this.findOwned(companyId, id);
    const key = material[MAP_FIELDS[kind]];
    if (!key) throw new NotFoundException('This material has no such texture.');
    const file = await this.storage.openStream(key);
    if (!file) throw new NotFoundException('The texture file is missing.');
    const extension = key.split('.').pop() ?? '';
    return {
      ...file,
      contentType: CONTENT_TYPES[extension] ?? 'application/octet-stream',
    } satisfies { stream: Readable; size: number; contentType: string };
  }

  private async findOwned(companyId: string, id: string): Promise<Material> {
    const material = await this.prisma.material.findFirst({ where: { id, companyId } });
    if (!material) throw new NotFoundException('Material not found.');
    return material;
  }

  private checkFiles(files: UploadedTextures) {
    for (const file of Object.values(files)) {
      if (file && !(ACCEPTED_TEXTURE_TYPES as readonly string[]).includes(file.mimetype)) {
        throw new BadRequestException('Texture images must be JPG, PNG, or WebP.');
      }
    }
  }

  /** Saves uploaded maps, deletes replaced or removed ones, and records the storage keys. */
  private async storeMaps(material: Material, files: UploadedTextures, remove: TextureMapKind[]) {
    const data: Partial<Record<(typeof MAP_FIELDS)[TextureMapKind], string | null>> = {};
    for (const kind of TEXTURE_MAP_KINDS) {
      const field = MAP_FIELDS[kind];
      const oldKey = material[field];
      const file = files[kind];
      if (file) {
        // A new key per upload, so browsers never show a cached old image.
        const key = `materials/${material.id}/${kind}-${Date.now()}.${EXTENSIONS[file.mimetype]}`;
        await this.storage.put(key, file.buffer);
        data[field] = key;
        if (oldKey) await this.storage.remove(oldKey);
      } else if (remove.includes(kind) && oldKey) {
        data[field] = null;
        await this.storage.remove(oldKey);
      }
    }
    if (Object.keys(data).length === 0) return material;
    return this.prisma.material.update({ where: { id: material.id }, data });
  }
}
