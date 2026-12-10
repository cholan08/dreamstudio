import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  createProjectRequestSchema,
  IMPORT_FILE_FIELD,
  type CreateProjectRequest,
  type CurrentUser as CurrentUserData,
  type ImportSummary,
  type ProjectDetail,
  type ProjectSummary,
} from '@dreamstudio/shared';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ImportsService } from '../imports/imports.service';
import { RATE_LIMITS } from '../common/rate-limit';
import { ProjectsService } from './projects.service';

const MAX_UPLOAD_BYTES = 300 * 1024 * 1024;

/** Projects of the signed-in user's company. */
@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly imports: ImportsService,
  ) {}

  /** `GET /api/projects` — the projects list. */
  @Get()
  list(@CurrentUser() user: CurrentUserData): Promise<ProjectSummary[]> {
    return this.projects.list(user.companyId);
  }

  /** `POST /api/projects` — create a project. */
  @Post()
  create(
    @CurrentUser() user: CurrentUserData,
    @Body(new ZodValidationPipe(createProjectRequestSchema)) body: CreateProjectRequest,
  ): Promise<ProjectSummary> {
    return this.projects.create(user.companyId, body);
  }

  /** `GET /api/projects/:id` — one project with its imports. */
  @Get(':id')
  get(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ProjectDetail> {
    return this.projects.get(user.companyId, id);
  }

  /** `POST /api/projects/:id/imports` — upload a Cabinet Vision ZIP / .vok as the next version. */
  @Throttle({ default: RATE_LIMITS.import })
  @Post(':id/imports')
  @UseInterceptors(FileInterceptor(IMPORT_FILE_FIELD, { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  upload(
    @CurrentUser() user: CurrentUserData,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<ImportSummary> {
    return this.imports.create(user.companyId, id, file, user.id);
  }
}
