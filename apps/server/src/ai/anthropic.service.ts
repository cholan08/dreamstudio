import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import * as Sentry from '@sentry/nestjs';
import type { ZodType } from 'zod';
import type { AiFeature } from '@dreamstudio/shared';
import { AiBudgetService } from './ai-budget.service';
import { AI_EFFORT, AI_MODEL, CLAUDE_TIMEOUT_MS, FALLBACK_BETA } from './ai.constants';
import { readStructured } from './claude-response';
import {
  GROK_URL,
  grokCost,
  grokTestMode,
  readGrokStructured,
  toGrokRequest,
  type GrokReply,
} from './grok-test';
import { claudeCost } from './pricing';

export interface StructuredRequest<T> {
  companyId: string;
  userId: string;
  feature: AiFeature;
  /** What it is for (import id…), stored with the usage record. */
  refId?: string;
  /** Stable instructions first; mark the last stable block with `cache_control` so it is cached. */
  system: Anthropic.Beta.BetaTextBlockParam[];
  /** The request itself (text and images). */
  content: string | Anthropic.Beta.BetaContentBlockParam[];
  /** The answer's shape (also sent to Claude as a JSON schema). Keep it simple and flat. */
  schema: ZodType<T>;
  maxTokens?: number;
}

/**
 * Calls Claude for one structured answer: checks the company's switch and monthly limit first,
 * records the cost of every call (also refusals and errors), and turns failures into short,
 * clear messages. Error messages and logs never contain the request's content (Sentry rules).
 */
@Injectable()
export class AnthropicService {
  private readonly logger = new Logger(AnthropicService.name);
  private client: Anthropic | null = null;

  constructor(private readonly budget: AiBudgetService) {}

  async structured<T>(request: StructuredRequest<T>): Promise<T> {
    await this.budget.assertCanSpend(request.companyId, 'claude');
    const testMode = grokTestMode();
    if (testMode.enabled) return this.structuredViaGrok(request, testMode.model);
    const client = this.getClient();
    const started = Date.now();
    const usage = {
      companyId: request.companyId,
      userId: request.userId,
      feature: request.feature,
      provider: 'anthropic' as const,
      refId: request.refId ?? null,
    };

    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await client.beta.messages.create({
        model: AI_MODEL,
        max_tokens: request.maxTokens ?? 16_000,
        betas: [FALLBACK_BETA],
        fallbacks: 'default',
        system: request.system,
        messages: [{ role: 'user', content: request.content }],
        output_config: {
          effort: AI_EFFORT[request.feature] ?? 'medium',
          format: betaZodOutputFormat(request.schema),
        },
      });
    } catch (error) {
      await this.budget.record({
        ...usage,
        model: AI_MODEL,
        costUsd: 0,
        status: 'ERROR',
        durationMs: Date.now() - started,
      });
      throw this.toHttpError(error);
    }

    const cost = claudeCost(response.model, response.usage);
    if (cost.unknownModels.length > 0) {
      this.logger.warn(
        `No price for ${cost.unknownModels.join(', ')}; counted at the highest rate.`,
      );
    }
    const outcome = readStructured(response, request.schema);
    await this.budget.record({
      ...usage,
      model: response.model,
      inputTokens: cost.inputTokens,
      outputTokens: cost.outputTokens,
      cacheReadTokens: cost.cacheReadTokens,
      cacheWriteTokens: cost.cacheWriteTokens,
      costUsd: cost.costUsd,
      status: outcome.kind === 'refused' ? 'REFUSED' : outcome.kind === 'ok' ? 'OK' : 'ERROR',
      durationMs: Date.now() - started,
    });

    switch (outcome.kind) {
      case 'ok':
        return outcome.value;
      case 'refused':
        this.logger.warn(
          `Claude declined a ${request.feature} request (category: ${response.stop_details?.category ?? 'none'}).`,
        );
        throw new UnprocessableEntityException(
          'The AI could not help with this request. Try other words.',
        );
      case 'truncated':
        throw new BadGatewayException('The AI answer was too long. Try a smaller request.');
      case 'invalid':
        Sentry.captureException(
          new Error(`Claude answer did not match the ${request.feature} schema.`),
        );
        throw new BadGatewayException('The AI answer could not be read. Please try again.');
    }
  }

  /**
   * LOCAL TEST MODE ONLY (grok-test.ts): the same request, answered by Grok (xAI), recorded with
   * provider "xai". Off on Railway and in production; never for client designs.
   */
  private async structuredViaGrok<T>(request: StructuredRequest<T>, model: string): Promise<T> {
    const started = Date.now();
    const usage = {
      companyId: request.companyId,
      userId: request.userId,
      feature: request.feature,
      provider: 'xai' as const,
      refId: request.refId ?? null,
    };
    const body = toGrokRequest({
      model,
      system: request.system,
      content: request.content as string | Parameters<typeof toGrokRequest>[0]['content'],
      schema: request.schema,
      effort: AI_EFFORT[request.feature] ?? 'medium',
      maxOutputTokens: request.maxTokens ?? 16_000,
    });

    let reply: GrokReply;
    try {
      const response = await fetch(GROK_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.XAI_API_KEY?.trim() ?? ''}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(CLAUDE_TIMEOUT_MS),
      });
      if (!response.ok) {
        // Test mode only: xAI's own message helps the developer (it never goes to Sentry).
        const detail = (await response.text().catch(() => '')).slice(0, 300);
        this.logger.warn(`Grok test call failed: HTTP ${response.status} ${detail}`);
        throw Object.assign(new Error('grok'), { status: response.status });
      }
      reply = (await response.json()) as GrokReply;
    } catch (error) {
      await this.budget.record({
        ...usage,
        model,
        costUsd: 0,
        status: 'ERROR',
        durationMs: Date.now() - started,
      });
      const status = (error as { status?: number }).status;
      if (status === 401 || status === 403) {
        throw new ServiceUnavailableException('The Grok test key was rejected (XAI_API_KEY).');
      }
      if (status === undefined || status === 429 || status >= 500) {
        throw new ServiceUnavailableException(
          'The AI service is busy. Please try again in a minute.',
        );
      }
      throw new BadGatewayException(`The Grok test request failed (HTTP ${status}).`);
    }

    const cost = grokCost(reply.usage);
    const outcome = readGrokStructured(reply, request.schema);
    await this.budget.record({
      ...usage,
      model: reply.model && reply.model !== 'latest' ? reply.model : model,
      inputTokens: cost.inputTokens,
      outputTokens: cost.outputTokens,
      cacheReadTokens: cost.cacheReadTokens,
      costUsd: cost.costUsd,
      status: outcome.kind === 'ok' ? 'OK' : 'ERROR',
      durationMs: Date.now() - started,
    });
    if (outcome.kind === 'ok') return outcome.value;
    this.logger.warn(`Grok test answer could not be used (${outcome.kind}).`);
    throw new BadGatewayException(
      outcome.kind === 'truncated'
        ? 'The AI answer was too long. Try a smaller request.'
        : 'The AI answer could not be read. Please try again.',
    );
  }

  private getClient(): Anthropic {
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey)
      throw new ServiceUnavailableException('This AI feature is not set up on the server yet.');
    // Explicit key only: never fall back to a developer's own Claude sign-in on this computer.
    this.client ??= new Anthropic({ apiKey, timeout: CLAUDE_TIMEOUT_MS, maxRetries: 1 });
    return this.client;
  }

  /** Short messages for the designer; problems on our side are reported to Sentry (status only). */
  private toHttpError(error: unknown): Error {
    if (
      error instanceof Anthropic.RateLimitError ||
      error instanceof Anthropic.InternalServerError ||
      error instanceof Anthropic.APIConnectionError
    ) {
      return new ServiceUnavailableException(
        'The AI service is busy. Please try again in a minute.',
      );
    }
    if (error instanceof Anthropic.APIError) {
      const setup =
        error instanceof Anthropic.AuthenticationError ||
        error instanceof Anthropic.PermissionDeniedError ||
        error instanceof Anthropic.NotFoundError;
      Sentry.captureException(new Error(`Claude API error ${error.status ?? 'unknown'}.`));
      this.logger.error(`Claude API error ${error.status ?? 'unknown'}.`);
      return setup
        ? new ServiceUnavailableException('AI is not set up correctly on the server.')
        : new BadGatewayException('The AI request failed. Please try again.');
    }
    return error instanceof Error ? error : new Error('AI request failed.');
  }
}
