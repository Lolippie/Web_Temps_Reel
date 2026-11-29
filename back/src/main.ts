import { NestFactory } from '@nestjs/core';
import { WsAdapter } from '@nestjs/platform-ws';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // WebSocket natif (paquet ws) pour le chat serveurs / cuisiniers
  app.useWebSocketAdapter(new WsAdapter(app));
  await app.listen(process.env.PORT ?? 4181);
}
void bootstrap();
