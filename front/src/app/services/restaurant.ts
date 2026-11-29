import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  RestaurantDto,
  restaurantSchema,
  UpdateRestaurantDto,
} from '@web-temps-reel/shared';

@Injectable({ providedIn: 'root' })
export class RestaurantService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/restaurant';

  getRestaurant(): Observable<RestaurantDto> {
    return this.http.get<unknown>(this.apiUrl).pipe(
      map((body) => restaurantSchema.parse(body)),
    );
  }

  updateRestaurant(update: UpdateRestaurantDto): Observable<RestaurantDto> {
    return this.http.patch<unknown>(this.apiUrl, update).pipe(
      map((body) => restaurantSchema.parse(body)),
    );
  }
}
