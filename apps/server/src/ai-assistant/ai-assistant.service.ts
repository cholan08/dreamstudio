import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AssistantRequest, AssistantResponse } from '@dreamstudio/shared';
import { AnthropicService } from '../ai/anthropic.service';
import { libraryText } from '../ai-materials/material-match';
import { PrismaService } from '../prisma/prisma.service';
import {
  ASSISTANT_INSTRUCTIONS,
  assistantAnswerSchema,
  furnitureText,
  requestContent,
  toCommands,
} from './assistant-prompt';

/**
 * Design assistant (Step B): one Claude call per message. Claude only returns a reply and a
 * list of commands; the browser runs them as one undo step, so nothing is stored here.
 */
@Injectable()
export class AiAssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly claude: AnthropicService,
  ) {}

  async ask(
    companyId: string,
    userId: string,
    request: AssistantRequest,
  ): Promise<AssistantResponse> {
    const version = await this.prisma.import.findFirst({
      where: { id: request.importId, project: { companyId } },
      select: { status: true },
    });
    if (!version) throw new NotFoundException('Import not found.');
    if (version.status !== 'READY') {
      throw new BadRequestException('This version has no 3D model yet.');
    }

    const [materials, models] = await Promise.all([
      this.prisma.material.findMany({
        where: { companyId, archived: false },
        select: {
          id: true,
          name: true,
          code: true,
          brand: true,
          category: true,
          color: true,
          roughness: true,
          metalness: true,
          updatedAt: true,
        },
      }),
      this.prisma.furnitureModel.findMany({
        where: { companyId, archived: false },
        select: {
          id: true,
          name: true,
          category: true,
          widthMm: true,
          heightMm: true,
          depthMm: true,
        },
      }),
    ]);
    const library = libraryText(materials);
    const furniture = furnitureText(models);

    const answer = await this.claude.structured({
      companyId,
      userId,
      feature: 'ASSISTANT',
      refId: request.importId,
      system: [
        { type: 'text', text: ASSISTANT_INSTRUCTIONS },
        // The libraries change rarely: cached after the first message.
        {
          type: 'text',
          text: `${library.text}\n\n${furniture.text}`,
          cache_control: { type: 'ephemeral' },
        },
      ],
      content: requestContent(request.scene, request.recent, request.message),
      schema: assistantAnswerSchema,
      maxTokens: 8000,
    });

    const { commands, dropped } = toCommands(answer, library.refToId, furniture.refToId);
    return { reply: answer.reply.trim().slice(0, 2000), commands, dropped };
  }
}
