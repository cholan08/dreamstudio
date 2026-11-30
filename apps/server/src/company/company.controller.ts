import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Put,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ACCEPTED_LOGO_TYPES,
  companySettingsInputSchema,
  MAX_LOGO_BYTES,
  type CompanySettings,
  type CompanySettingsInput,
  type CurrentUser as CurrentUserData,
} from '@dreamstudio/shared';
import { AdminOnly, CurrentUser } from '../auth/decorators';
import type { Company } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};
const CONTENT_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
};

/** Checks the first bytes, not only the browser's claimed type. */
function looksLikeImage(bytes: Uint8Array, type: string): boolean {
  if (type === 'image/png') return bytes[0] === 0x89 && bytes[1] === 0x50;
  if (type === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8;
  if (type === 'image/webp') {
    return String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP';
  }
  return false;
}

function toSettings(company: Company): CompanySettings {
  return {
    id: company.id,
    name: company.name,
    brandColor: company.brandColor,
    introText: company.introText,
    outroText: company.outroText,
    hasLogo: Boolean(company.logoKey),
    updatedAt: company.updatedAt.toISOString(),
  };
}

function parseInput(data: unknown): CompanySettingsInput {
  let json: unknown;
  try {
    json = JSON.parse(typeof data === 'string' ? data : '');
  } catch {
    throw new BadRequestException('Company settings are missing.');
  }
  const result = companySettingsInputSchema.safeParse(json);
  if (!result.success) {
    throw new BadRequestException(result.error.issues.map((issue) => issue.message).join(' '));
  }
  return result.data;
}

/** The signed-in user's company: name and branding (logo, colour, video texts). */
@Controller('company')
export class CompanyController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** `GET /api/company` */
  @Get()
  async get(@CurrentUser() user: CurrentUserData): Promise<CompanySettings> {
    return toSettings(await this.find(user.companyId));
  }

  /** `PUT /api/company` — admins (multipart: `data` JSON, optional `logo`). */
  @AdminOnly()
  @Put()
  @UseInterceptors(FileInterceptor('logo', { limits: { fileSize: MAX_LOGO_BYTES } }))
  async update(
    @CurrentUser() user: CurrentUserData,
    @Body('data') data: unknown,
    @UploadedFile() logo: Express.Multer.File | undefined,
  ): Promise<CompanySettings> {
    const input = parseInput(data);
    if (
      logo &&
      (!(ACCEPTED_LOGO_TYPES as readonly string[]).includes(logo.mimetype) ||
        !looksLikeImage(logo.buffer, logo.mimetype))
    ) {
      throw new BadRequestException('The logo must be a PNG, JPG, or WebP image.');
    }
    const company = await this.find(user.companyId);
    let logoKey = company.logoKey;
    if (logo) {
      logoKey = `company/${company.id}/logo-${Date.now()}.${EXTENSIONS[logo.mimetype]}`;
      await this.storage.put(logoKey, logo.buffer);
    } else if (input.removeLogo) {
      logoKey = null;
    }
    const updated = await this.prisma.company.update({
      where: { id: company.id },
      data: {
        name: input.name,
        brandColor: input.brandColor,
        introText: input.introText,
        outroText: input.outroText,
        logoKey,
      },
    });
    if (company.logoKey && company.logoKey !== logoKey) await this.storage.remove(company.logoKey);
    return toSettings(updated);
  }

  /** `GET /api/company/logo` */
  @Get('logo')
  async logo(@CurrentUser() user: CurrentUserData): Promise<StreamableFile> {
    const company = await this.find(user.companyId);
    const file = company.logoKey ? await this.storage.openStream(company.logoKey) : null;
    if (!file || !company.logoKey) throw new NotFoundException('No logo.');
    const extension = company.logoKey.split('.').pop() ?? '';
    return new StreamableFile(file.stream, {
      type: CONTENT_TYPES[extension] ?? 'application/octet-stream',
      length: file.size,
    });
  }

  private async find(companyId: string): Promise<Company> {
    const company = await this.prisma.company.findUnique({ where: { id: companyId } });
    if (!company) throw new NotFoundException('Company not found.');
    return company;
  }
}
