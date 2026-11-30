import {
  Body,
  Controller,
  Get,
  InternalServerErrorException,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Put,
} from '@nestjs/common';
import {
  EMPTY_SCENE_DATA,
  sceneDataSchema,
  type CurrentUser as CurrentUserData,
  type SceneData,
  type SceneResponse,
} from '@dreamstudio/shared';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Editor choices (materials per part…) of one import version. The client saves automatically. */
@Controller('imports/:importId/scene')
export class ScenesController {
  constructor(private readonly prisma: PrismaService) {}

  /** `GET /api/imports/:importId/scene` — empty scene if nothing was saved yet. */
  @Get()
  async get(
    @CurrentUser() user: CurrentUserData,
    @Param('importId', ParseUUIDPipe) importId: string,
  ): Promise<SceneResponse> {
    await this.requireImport(user.companyId, importId);
    const scene = await this.prisma.scene.findUnique({ where: { importId } });
    if (!scene) return { importId, data: EMPTY_SCENE_DATA, updatedAt: null };

    const parsed = sceneDataSchema.safeParse(scene.data);
    // Never hand back an empty scene for unreadable data: the next save would overwrite it.
    if (!parsed.success)
      throw new InternalServerErrorException('The saved scene could not be read.');
    return { importId, data: parsed.data, updatedAt: scene.updatedAt.toISOString() };
  }

  /** `PUT /api/imports/:importId/scene` — replace the saved scene. Last save wins. */
  @Put()
  async save(
    @CurrentUser() user: CurrentUserData,
    @Param('importId', ParseUUIDPipe) importId: string,
    @Body(new ZodValidationPipe(sceneDataSchema)) data: SceneData,
  ): Promise<SceneResponse> {
    const { projectId } = await this.requireImport(user.companyId, importId);
    const json = data as unknown as Prisma.InputJsonValue;
    const scene = await this.prisma.scene.upsert({
      where: { importId },
      create: { importId, data: json, updatedById: user.id },
      update: { data: json, updatedById: user.id },
    });
    // Keeps the projects list sorted by recent work.
    await this.prisma.project.update({ where: { id: projectId }, data: { updatedAt: new Date() } });
    return { importId, data, updatedAt: scene.updatedAt.toISOString() };
  }

  /** A converted import of a project of this company. */
  private async requireImport(companyId: string, importId: string) {
    const found = await this.prisma.import.findFirst({
      where: { id: importId, status: 'READY', project: { companyId } },
      select: { projectId: true },
    });
    if (!found) throw new NotFoundException('Import not found.');
    return found;
  }
}
