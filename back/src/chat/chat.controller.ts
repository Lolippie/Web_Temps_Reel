import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import {
  createBannedWordSchema,
  type CreateBannedWordDto,
} from '@web-temps-reel/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ChatService } from './chat.service';

/** Gestion des mots bannis du chat (board manager). */
@Controller('chat/banned-words')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get()
  findAll() {
    return this.chatService.listBannedWords();
  }

  @Post()
  create(
    @Body(new ZodValidationPipe(createBannedWordSchema))
    body: CreateBannedWordDto,
  ) {
    return this.chatService.addBannedWord(body.word);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.chatService.removeBannedWord(id);
  }
}
