import { Body, Controller, Get, Param, ParseUUIDPipe, Post, StreamableFile } from '@nestjs/common';
import {
  carryOverRequestSchema,
  type CarryOverRequest,
  type CurrentUser as CurrentUserData,
  type ImportReport,
  type ImportSync,
} from '@dreamstudio/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ImportSyncService } from './import-sync.service';
import { CurrentUser } from '../auth/decorators';
import { ImportsService } from './imports.service';

/** Reading imports. Uploading is `POST /api/projects/:id/imports` (ProjectsController). */
@Controller('imports')
export class ImportsController {
  constructor(
    private readonly imports: ImportsService,
    private readonly sync: ImportSyncService,
  ) {}

  /**
   * `POST /api/imports/:id/carry-over` — replace this version's work with another version's
   * (materials matched part by part, lighting, furniture, views).
   */
  @Post(':id/carry-over')
  carryOver(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(carryOverRequestSchema)) body: CarryOverRequest,
  ): Promise<ImportSync> {
    return this.sync.carryOver(body.fromImportId, id, user.id, user.companyId);
  }

  /** `GET /api/imports/:id/report` — the import report. */
  @Get(':id/report')
  report(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ImportReport> {
    return this.imports.getReport(user.companyId, id);
  }

  /** `GET /api/imports/:id/model.glb` — the converted 3D model. */
  @Get(':id/model.glb')
  async model(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StreamableFile> {
    const { stream, size } = await this.imports.openModel(user.companyId, id);
    return new StreamableFile(stream, { type: 'model/gltf-binary', length: size });
  }
}
