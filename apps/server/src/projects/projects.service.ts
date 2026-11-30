import { Injectable, NotFoundException } from '@nestjs/common';
import type { CreateProjectRequest, ProjectDetail, ProjectSummary } from '@dreamstudio/shared';
import type { Import, Project } from '../generated/prisma/client';
import { toImportSummary } from '../imports/import.mapper';
import { PrismaService } from '../prisma/prisma.service';

type LatestImport = Pick<Import, 'id' | 'version' | 'status' | 'createdAt'>;

function toProjectSummary(
  project: Project,
  importCount: number,
  latest: LatestImport | undefined,
): ProjectSummary {
  return {
    id: project.id,
    name: project.name,
    customerName: project.customerName,
    status: project.status,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
    importCount,
    latestImport: latest
      ? {
          id: latest.id,
          version: latest.version,
          status: latest.status,
          createdAt: latest.createdAt.toISOString(),
        }
      : null,
  };
}

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  /** All projects of the company, most recently changed first. */
  async list(companyId: string): Promise<ProjectSummary[]> {
    const projects = await this.prisma.project.findMany({
      where: { companyId },
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { imports: true } },
        imports: {
          orderBy: { version: 'desc' },
          take: 1,
          select: { id: true, version: true, status: true, createdAt: true },
        },
      },
    });
    return projects.map((p) => toProjectSummary(p, p._count.imports, p.imports[0]));
  }

  async create(companyId: string, input: CreateProjectRequest): Promise<ProjectSummary> {
    const project = await this.prisma.project.create({
      data: { companyId, name: input.name, customerName: input.customerName || null },
    });
    return toProjectSummary(project, 0, undefined);
  }

  /** One project with all its imports, newest first. */
  async get(companyId: string, id: string): Promise<ProjectDetail> {
    const project = await this.prisma.project.findFirst({
      where: { id, companyId },
      include: { imports: { orderBy: { version: 'desc' } } },
    });
    if (!project) throw new NotFoundException('Project not found.');
    return {
      ...toProjectSummary(project, project.imports.length, project.imports[0]),
      imports: project.imports.map(toImportSummary),
    };
  }
}
