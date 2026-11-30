import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Put,
} from '@nestjs/common';
import {
  normalizeSourceName,
  saveAliasRequestSchema,
  type CurrentUser as CurrentUserData,
  type MaterialAlias,
  type SaveAliasRequest,
} from '@dreamstudio/shared';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { MaterialAlias as MaterialAliasRecord } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const toAlias = (alias: MaterialAliasRecord): MaterialAlias => ({
  id: alias.id,
  sourceName: alias.sourceName,
  materialId: alias.materialId,
  createdAt: alias.createdAt.toISOString(),
});

/**
 * Remembered choices: "Cabinet Vision material X always shows as library material Y".
 * Any signed-in user can remember or forget a choice for their company.
 */
@Controller('material-aliases')
export class AliasesController {
  constructor(private readonly prisma: PrismaService) {}

  /** `GET /api/material-aliases` */
  @Get()
  async list(@CurrentUser() user: CurrentUserData): Promise<MaterialAlias[]> {
    const aliases = await this.prisma.materialAlias.findMany({
      where: { companyId: user.companyId },
      orderBy: { sourceName: 'asc' },
    });
    return aliases.map(toAlias);
  }

  /** `PUT /api/material-aliases` — remember (or change) the material for a Cabinet Vision name. */
  @Put()
  async save(
    @CurrentUser() user: CurrentUserData,
    @Body(new ZodValidationPipe(saveAliasRequestSchema)) body: SaveAliasRequest,
  ): Promise<MaterialAlias> {
    const material = await this.prisma.material.findFirst({
      where: { id: body.materialId, companyId: user.companyId },
      select: { id: true },
    });
    if (!material) throw new NotFoundException('Material not found.');
    const sourceName = normalizeSourceName(body.sourceName);
    const alias = await this.prisma.materialAlias.upsert({
      where: { companyId_sourceName: { companyId: user.companyId, sourceName } },
      create: {
        companyId: user.companyId,
        sourceName,
        materialId: material.id,
        createdById: user.id,
      },
      update: { materialId: material.id, createdById: user.id },
    });
    return toAlias(alias);
  }

  /** `DELETE /api/material-aliases/:id` — forget a remembered choice. */
  @Delete(':id')
  async remove(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ deleted: true }> {
    const { count } = await this.prisma.materialAlias.deleteMany({
      where: { id, companyId: user.companyId },
    });
    if (count === 0) throw new NotFoundException('Remembered choice not found.');
    return { deleted: true };
  }
}
