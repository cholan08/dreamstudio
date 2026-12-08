import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import {
  AI_FEATURES,
  type AiCallStatus,
  type AiFeature,
  type AiSettingsInput,
  type AiStatus,
  type AiUsageSummary,
} from '@dreamstudio/shared';
import { PrismaService } from '../prisma/prisma.service';
import { aiConfigured, aiTestModeLabel, type AiService } from './ai.constants';
import { checkBudget, monthWindow, monthWindowOf, type MonthWindow } from './budget';
import { roundUsd } from './pricing';

/** One AI call, as recorded in AiUsage. No prompts, replies or file names. */
export interface AiUsageEntry {
  companyId: string;
  userId: string | null;
  feature: AiFeature;
  /** "xai" only in the local Grok test mode (grok-test.ts). */
  provider: 'anthropic' | 'fal' | 'xai';
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  units?: number;
  costUsd: number;
  status: AiCallStatus;
  durationMs: number;
  refId?: string | null;
}

/** The company's AI switch, monthly limit and usage records. */
@Injectable()
export class AiBudgetService {
  private readonly logger = new Logger(AiBudgetService.name);

  constructor(private readonly prisma: PrismaService) {}

  async status(companyId: string, now = new Date()): Promise<AiStatus> {
    const company = await this.company(companyId);
    const window = monthWindow(now);
    const usedUsd = await this.usedIn(companyId, window);
    const limitUsd = company.aiMonthlyLimitUsd.toNumber();
    return {
      enabled: company.aiEnabled,
      configured: aiConfigured(),
      testMode: aiTestModeLabel(),
      month: window.month,
      usedUsd,
      limitUsd,
      paused: company.aiEnabled && usedUsd >= limitUsd,
      resetsAt: window.end.toISOString(),
    };
  }

  async saveSettings(companyId: string, input: AiSettingsInput): Promise<AiStatus> {
    await this.company(companyId);
    await this.prisma.company.update({
      where: { id: companyId },
      data: {
        aiEnabled: input.enabled,
        aiMonthlyLimitUsd: Math.round(input.monthlyLimitUsd * 100) / 100,
      },
    });
    return this.status(companyId);
  }

  /** Throws a clear error when a new call to `service` may not start now. */
  async assertCanSpend(companyId: string, service: AiService): Promise<void> {
    const status = await this.status(companyId);
    const check = checkBudget({
      enabled: status.enabled,
      configured: status.configured[service],
      limitUsd: status.limitUsd,
      usedUsd: status.usedUsd,
    });
    if (check === 'off') {
      throw new ForbiddenException(
        'AI features are turned off for your company. An admin can turn them on on the Company page.',
      );
    }
    if (check === 'not-configured') {
      throw new ServiceUnavailableException('This AI feature is not set up on the server yet.');
    }
    if (check === 'limit') {
      throw new HttpException(
        "This month's AI limit is reached. An admin can raise it on the Company page.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Records a call. A failure here is reported but never fails the user's request. */
  async record(entry: AiUsageEntry): Promise<void> {
    try {
      await this.prisma.aiUsage.create({
        data: {
          companyId: entry.companyId,
          userId: entry.userId,
          feature: entry.feature,
          provider: entry.provider,
          model: entry.model,
          inputTokens: entry.inputTokens ?? 0,
          outputTokens: entry.outputTokens ?? 0,
          cacheReadTokens: entry.cacheReadTokens ?? 0,
          cacheWriteTokens: entry.cacheWriteTokens ?? 0,
          units: entry.units ?? 0,
          costUsd: roundUsd(entry.costUsd),
          status: entry.status,
          durationMs: Math.round(entry.durationMs),
          refId: entry.refId ?? null,
        },
      });
    } catch (error) {
      this.logger.error('Could not record an AI call.');
      Sentry.captureException(error);
    }
  }

  /** Totals per feature and the latest calls of a month ("YYYY-MM"; default: this month). */
  async usage(companyId: string, month?: string): Promise<AiUsageSummary> {
    const window = month ? monthWindowOf(month) : monthWindow(new Date());
    const where = { companyId, createdAt: { gte: window.start, lt: window.end } };
    const [groups, recent] = await Promise.all([
      this.prisma.aiUsage.groupBy({
        by: ['feature'],
        where,
        _sum: { costUsd: true },
        _count: { _all: true },
      }),
      this.prisma.aiUsage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: { user: { select: { name: true } } },
      }),
    ]);
    const byFeature = AI_FEATURES.map((feature) => {
      const group = groups.find((item) => item.feature === feature);
      return {
        feature,
        calls: group?._count._all ?? 0,
        costUsd: roundUsd(group?._sum.costUsd?.toNumber() ?? 0),
      };
    }).filter((item) => item.calls > 0);
    return {
      month: window.month,
      totalUsd: roundUsd(byFeature.reduce((sum, item) => sum + item.costUsd, 0)),
      calls: byFeature.reduce((sum, item) => sum + item.calls, 0),
      byFeature,
      recent: recent.map((row) => ({
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        userName: row.user?.name ?? null,
        feature: row.feature,
        model: row.model,
        costUsd: row.costUsd.toNumber(),
        status: row.status,
      })),
    };
  }

  private async usedIn(companyId: string, window: MonthWindow): Promise<number> {
    const result = await this.prisma.aiUsage.aggregate({
      where: { companyId, createdAt: { gte: window.start, lt: window.end } },
      _sum: { costUsd: true },
    });
    return roundUsd(result._sum.costUsd?.toNumber() ?? 0);
  }

  private async company(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { aiEnabled: true, aiMonthlyLimitUsd: true },
    });
    if (!company) throw new NotFoundException('Company not found.');
    return company;
  }
}
