import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  bannedWordListSchema,
  bannedWordSchema,
  type BannedWordDto,
  type CreateBannedWordDto,
} from '@web-temps-reel/shared';

/** Mots bannis du chat, gérés par le manager. */
@Injectable({ providedIn: 'root' })
export class ChatModerationService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/chat/banned-words';

  getBannedWords(): Observable<BannedWordDto[]> {
    return this.http.get<unknown>(this.apiUrl).pipe(map((body) => bannedWordListSchema.parse(body)));
  }

  addBannedWord(word: CreateBannedWordDto): Observable<BannedWordDto> {
    return this.http.post<unknown>(this.apiUrl, word).pipe(map((body) => bannedWordSchema.parse(body)));
  }

  removeBannedWord(id: string): Observable<unknown> {
    return this.http.delete<unknown>(`${this.apiUrl}/${id}`);
  }
}
