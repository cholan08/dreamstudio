import { randomUUID } from 'node:crypto';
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
import { StorageService } from '../storage/storage.service';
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
import { finishUpscaledImage, pngSize } from './upscale-image';

interface UpscaleInput {
  renderId: string;
  width: number;
  height: number;
  /** File type of the saved 4K image (the original's). Missing on jobs from before 2026-12-17. */
  format?: 'jpeg' | 'png';
  /** The logo layer, laid on after upscaling (deleted when the job ends). */
  overlayKey?: string;
}

/** Sent by the Photoreal window: the image without the logo (lossless) and the logo layer. */
export interface UpscaleFiles {
  source?: { buffer: Buffer };
  overlay?: { buffer: Buffer };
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
    private readonly storage: StorageService,
  ) {}

  /**
   * Starts a 4K upscale of a saved image (costs money). One open job per image. From the Photoreal
   * window comes the image without the logo (lossless PNG, same size) and the logo layer at 4K:
   * the AI then never sees the logo or JPEG blocks, and the logo is laid on sharp afterwards.
   * Without them (Media panel) the saved file is used, logo and all.
   */
  async startUpscale(
    user: CurrentUser,
    renderId: string,
    files: UpscaleFiles = {},
  ): Promise<AiJob> {
    const { render, bytes: saved } = await this.renders.readImage(user.companyId, renderId);
    const target = upscaleTarget(render.width, render.height);
    if (!target) throw new BadRequestException('This image is already 4K.');
    const settings = render.settings as { watermark?: boolean } | null;
    const source = files.source?.buffer ?? null;
    const overlay = files.overlay?.buffer ?? null;
    if (source) {
      const size = await pngSize(source);
      if (!size || size.width !== render.width || size.height !== render.height) {
        throw new BadRequestException('The clean copy does not match the image.');
      }
      if (settings?.watermark && !overlay) {
        throw new BadRequestException('The logo layer is missing.');
      }
    }
    if (overlay) {
      const size = await pngSize(overlay);
      if (!source || !size || size.width !== target.width || size.height !== target.height) {
        throw new BadRequestException('The logo layer does not match the 4K size.');
      }
    }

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
    const overlayKey = overlay ? `ai-jobs/${randomUUID()}/overlay.png` : undefined;
    let requestId: string;
    try {
      const upload = source ?? saved;
      const type = source || format === 'png' ? 'image/png' : 'image/jpeg';
      const url = await this.fal.uploadImage(upload, type);
      requestId = await this.fal.submitUpscale(url, target.factor);
      if (overlay && overlayKey) await this.storage.put(overlayKey, overlay);
    } catch (error) {
      await this.record(user.companyId, user.id, 0, 'ERROR', started, renderId);
      throw error;
    }
    const input: UpscaleInput = {
      renderId,
      width: target.width,
      height: target.height,
      format,
      overlayKey,
    };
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
      const downloaded = await this.download(url);
      const { render, thumbnail } = await this.renders.readImage(job.companyId, input.renderId);
      const overlay = input.overlayKey ? await this.readAll(input.overlayKey) : null;
      if (input.overlayKey && !overlay) throw new Error('The logo layer is missing.');
      const bytes = await finishUpscaledImage(downloaded, {
        width: input.width,
        height: input.height,
        format: input.format ?? (render.format === 'png' ? 'png' : 'jpeg'),
        overlay,
      });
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
      await this.removeOverlay(input);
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

  /** Deletes a job's logo layer (it is only needed until the 4K image is saved). */
  private async removeOverlay(input: UpscaleInput): Promise<void> {
    if (!input.overlayKey) return;
    try {
      await this.storage.remove(input.overlayKey);
    } catch {
      this.logger.warn('Could not delete a logo layer of an AI job.');
    }
  }

  private async readAll(key: string): Promise<Buffer | null> {
    const file = await this.storage.openStream(key);
    if (!file) return null;
    const chunks: Buffer[] = [];
    for await (const chunk of file.stream) chunks.push(Buffer.from(chunk as Uint8Array));
    return Buffer.concat(chunks);
  }

  private async fail(job: AiJobRow, message: string, costUsd: number): Promise<AiJobRow> {
    const failed = await this.prisma.aiJob.update({
      where: { id: job.id },
      data: { status: 'FAILED', error: message, finishedAt: new Date() },
    });
    await this.removeOverlay(job.input as unknown as UpscaleInput);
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
