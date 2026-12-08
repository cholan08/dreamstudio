import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  UPSCALE_ENDPOINT,
  upscaleCostUsd,
  upscaleTarget,
  type AiFeature,
  type AiJob,
  type CurrentUser,
} from '@dreamstudio/shared';
import { AiBudgetService } from '../ai/ai-budget.service';
import { FalService } from '../ai/fal.service';
import type { AiJob as AiJobRow, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RendersService } from '../renders/renders.service';
import {
  CHECK_EVERY_MS,
  isFalFileUrl,
  MAX_RESULT_BYTES,
  nextStep,
  OPEN_STATUSES,
  RECENT_JOBS_MS,
  statusFromFal,
  toJobRecord,
} from './jobs';

interface UpscaleInput {
  renderId: string;
  width: number;
  height: number;
}

/**
 * Longer AI tasks at fal.ai. Step C: 4K upscaling of a saved photoreal image. The job is checked
 * when the browser polls; the result is saved once (status SAVING is claimed by one request).
 */
@Injectable()
export class AiJobsService {
  private readonly logger = new Logger(AiJobsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly budget: AiBudgetService,
    private readonly fal: FalService,
    private readonly renders: RendersService,
  ) {}

  /** Starts a 4K upscale of a saved image (costs money). One open job per image. */
  async startUpscale(user: CurrentUser, renderId: string): Promise<AiJob> {
    const { render, bytes } = await this.renders.readImage(user.companyId, renderId);
    const target = upscaleTarget(render.width, render.height);
    if (!target) throw new BadRequestException('This image is already 4K.');

    const running = await this.prisma.aiJob.findFirst({
      where: {
        companyId: user.companyId,
        feature: 'UPSCALE',
        status: { in: [...OPEN_STATUSES, 'SAVING'] },
        input: { path: ['renderId'], equals: renderId },
      },
    });
    if (running) return toJobRecord(running);

    await this.budget.assertCanSpend(user.companyId, 'images');
    const started = Date.now();
    const format = render.format === 'png' ? 'png' : 'jpeg';
    let requestId: string;
    try {
      const url = await this.fal.uploadImage(bytes, format === 'png' ? 'image/png' : 'image/jpeg');
      requestId = await this.fal.submitUpscale(url, target.factor, format);
    } catch (error) {
      await this.record(user.companyId, user.id, 0, 'ERROR', started, renderId);
      throw error;
    }
    const input: UpscaleInput = { renderId, width: target.width, height: target.height };
    const job = await this.prisma.aiJob.create({
      data: {
        companyId: user.companyId,
        userId: user.id,
        feature: 'UPSCALE',
        endpoint: UPSCALE_ENDPOINT,
        falRequestId: requestId,
        input: input as unknown as Prisma.InputJsonValue,
      },
    });
    return toJobRecord(job);
  }

  /** Recent jobs of the company (open ones are checked first), newest first. */
  async list(companyId: string, feature: AiFeature): Promise<AiJob[]> {
    const rows = await this.prisma.aiJob.findMany({
      where: { companyId, feature, createdAt: { gte: new Date(Date.now() - RECENT_JOBS_MS) } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    const checked = await Promise.all(rows.map((row) => this.check(row)));
    return checked.map(toJobRecord);
  }

  /** Moves a job on: asks fal (at most every few seconds), saves the result, or gives up. */
  private async check(job: AiJobRow): Promise<AiJobRow> {
    const now = new Date();
    const step = nextStep(job, now);
    if (step === 'none' || step === 'wait') return job;
    if (step === 'timeout') {
      return this.fail(job, 'The upscaling took too long. Please try again.', 0);
    }

    // Claim this check, so several polling browsers do not all ask fal at once.
    const claimed = await this.prisma.aiJob.updateMany({
      where: {
        id: job.id,
        status: { in: OPEN_STATUSES },
        OR: [{ checkedAt: null }, { checkedAt: { lt: new Date(now.getTime() - CHECK_EVERY_MS) } }],
      },
      data: { checkedAt: now },
    });
    if (claimed.count === 0) return this.reload(job);

    let status;
    try {
      status = statusFromFal(await this.fal.status(job.endpoint, job.falRequestId));
    } catch (error) {
      // Busy or unreachable: try again at the next poll (the time limit still applies).
      this.logger.warn(`Could not check AI job ${job.id}: ${(error as Error).message}`);
      return this.reload(job);
    }
    if (status !== 'SAVING') {
      return status === job.status
        ? this.reload(job)
        : this.prisma.aiJob.update({ where: { id: job.id }, data: { status } });
    }

    // Done at fal: exactly one request saves the result.
    const saving = await this.prisma.aiJob.updateMany({
      where: { id: job.id, status: { in: OPEN_STATUSES } },
      data: { status: 'SAVING' },
    });
    if (saving.count === 0) return this.reload(job);
    return this.saveUpscale(job);
  }

  private async saveUpscale(job: AiJobRow): Promise<AiJobRow> {
    const input = job.input as unknown as UpscaleInput;
    const cost = upscaleCostUsd(input.width, input.height);
    let url: string;
    try {
      url = await this.fal.upscaleResult(job.falRequestId);
    } catch (error) {
      // fal could not make the image (it does not charge for failed requests).
      const message =
        error instanceof HttpException && error.getStatus() === 400
          ? 'The AI service could not upscale this image.'
          : 'The upscaling failed at the AI service. Please try again.';
      return this.fail(job, message, 0);
    }
    try {
      const bytes = await this.download(url);
      const { render, thumbnail } = await this.renders.readImage(job.companyId, input.renderId);
      const saved = await this.renders.storeDerived(
        render,
        job.userId,
        bytes,
        { width: input.width, height: input.height },
        thumbnail,
      );
      const done = await this.prisma.aiJob.update({
        where: { id: job.id },
        data: {
          status: 'DONE',
          result: { renderId: saved.id } as Prisma.InputJsonValue,
          finishedAt: new Date(),
        },
      });
      await this.record(
        job.companyId,
        job.userId,
        cost,
        'OK',
        job.createdAt.getTime(),
        job.id,
        input,
      );
      return done;
    } catch (error) {
      this.logger.error(`Could not save AI job ${job.id}: ${(error as Error).message}`);
      // fal made (and charged for) the image even though saving it failed.
      return this.fail(job, 'The 4K image could not be saved. Please try again.', cost);
    }
  }

  private async download(url: string): Promise<Buffer> {
    if (!isFalFileUrl(url)) throw new BadGatewayException('Unexpected result address.');
    const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
    if (!response.ok) throw new BadGatewayException(`Download failed (${response.status}).`);
    const length = Number(response.headers.get('content-length') ?? 0);
    if (length > MAX_RESULT_BYTES) throw new BadGatewayException('The result is too large.');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_RESULT_BYTES) throw new BadGatewayException('The result is too large.');
    return bytes;
  }

  private async fail(job: AiJobRow, message: string, costUsd: number): Promise<AiJobRow> {
    const failed = await this.prisma.aiJob.update({
      where: { id: job.id },
      data: { status: 'FAILED', error: message, finishedAt: new Date() },
    });
    await this.record(
      job.companyId,
      job.userId,
      costUsd,
      'ERROR',
      job.createdAt.getTime(),
      job.id,
      job.input as unknown as UpscaleInput,
    );
    return failed;
  }

  private reload(job: AiJobRow): Promise<AiJobRow> {
    return this.prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } });
  }

  private record(
    companyId: string,
    userId: string | null,
    costUsd: number,
    status: 'OK' | 'ERROR',
    startedAt: number,
    refId: string,
    input?: UpscaleInput,
  ): Promise<void> {
    return this.budget.record({
      companyId,
      userId,
      feature: 'UPSCALE',
      provider: 'fal',
      model: UPSCALE_ENDPOINT,
      units: input ? (input.width * input.height) / 1_000_000 : 0,
      costUsd,
      status,
      durationMs: Date.now() - startedAt,
      refId,
    });
  }
}
