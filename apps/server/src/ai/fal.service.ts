import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiError, createFalClient, ValidationError, type FalClient } from '@fal-ai/client';
import * as Sentry from '@sentry/nestjs';
import { UPSCALE_ENDPOINT } from '@dreamstudio/shared';

/** Topaz model at fal ("precision" = faithful, non-generative). */
export const UPSCALE_MODEL = 'High Fidelity V2';

/** fal keeps uploaded and generated files this long, then deletes them (client images). */
const FILE_LIFETIME = '1h' as const;

export type FalQueueStatus = 'IN_QUEUE' | 'IN_PROGRESS' | 'COMPLETED';

/**
 * fal.ai for the image features (4K upscaling; later material / 3D model from a photo). Only the
 * AI jobs call it, after the company's switch and monthly limit are checked. Explicit `FAL_KEY`
 * only. Error messages and logs never contain client data.
 */
@Injectable()
export class FalService {
  private readonly logger = new Logger(FalService.name);
  private client: FalClient | null = null;

  /** Uploads an image to fal's storage (deleted after an hour); returns its URL. */
  async uploadImage(bytes: Uint8Array, contentType: string): Promise<string> {
    try {
      const blob = new Blob([new Uint8Array(bytes)], { type: contentType });
      return await this.getClient().storage.upload(blob, {
        lifecycle: { expiresIn: FILE_LIFETIME },
      });
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  /**
   * Queues a 4K upscale (non-generative, High Fidelity model); returns fal's request id.
   * Always PNG back: fal's JPEG has no quality setting, so we encode the final file once ourselves.
   */
  async submitUpscale(imageUrl: string, factor: number): Promise<string> {
    try {
      const queued = await this.getClient().queue.submit(UPSCALE_ENDPOINT, {
        input: {
          image_url: imageUrl,
          // Chosen by a side-by-side test against a real 4K render (2026-12-17): closest to it
          // and sharp, nothing invented ("Standard V2" doubled tile lines). Our renders are
          // already noise-free, so the upscaler's own smoothing is off.
          model: UPSCALE_MODEL,
          denoise: 0,
          upscale_factor: Math.round(factor * 1000) / 1000,
          output_format: 'png',
          // Faces would be re-drawn; a design image must stay exactly as rendered.
          face_enhancement: false,
        },
        storageSettings: { expiresIn: FILE_LIFETIME },
      });
      return queued.request_id;
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  async status(endpoint: string, requestId: string): Promise<FalQueueStatus> {
    try {
      const status = await this.getClient().queue.status(endpoint, { requestId });
      return status.status;
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  /** The finished upscale's image URL. */
  async upscaleResult(requestId: string): Promise<string> {
    try {
      const result = await this.getClient().queue.result(UPSCALE_ENDPOINT, { requestId });
      const url = result.data.image?.url;
      if (!url) throw new BadGatewayException('The AI service returned no image.');
      return url;
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  private getClient(): FalClient {
    const key = process.env.FAL_KEY?.trim();
    if (!key) {
      throw new ServiceUnavailableException('This AI feature is not set up on the server yet.');
    }
    this.client ??= createFalClient({ credentials: key });
    return this.client;
  }

  /** Short messages for the designer; problems on our side go to Sentry (status only). */
  private toHttpError(error: unknown): Error {
    if (
      error instanceof BadGatewayException ||
      error instanceof ServiceUnavailableException ||
      error instanceof BadRequestException
    ) {
      return error;
    }
    if (error instanceof ValidationError) {
      return new BadRequestException('The AI service could not use this image.');
    }
    if (error instanceof ApiError) {
      this.logger.error(`fal API error ${error.status}.`);
      if (error.status === 401 || error.status === 403) {
        Sentry.captureException(new Error(`fal API error ${error.status}.`));
        return new ServiceUnavailableException('AI is not set up correctly on the server.');
      }
      if (error.status === 429 || error.status >= 500) {
        return new ServiceUnavailableException(
          'The AI service is busy. Please try again in a minute.',
        );
      }
      Sentry.captureException(new Error(`fal API error ${error.status}.`));
      return new BadGatewayException('The AI request failed. Please try again.');
    }
    this.logger.error('fal request failed (network).');
    return new ServiceUnavailableException(
      'The AI service could not be reached. Please try again.',
    );
  }
}
