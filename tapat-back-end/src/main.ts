import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';

// Development only: also allow the Vite dev server opened from a phone on the same Wi-Fi.
const LOCAL_DEV_ORIGIN =
  /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}):3001$/;

async function bootstrap() {
  // Refuse to start with a weak secret, or without a frontend address in production.
  if ((process.env.JWT_SECRET ?? '').length < 32) {
    throw new Error('JWT_SECRET must be set and at least 32 characters long');
  }
  const isDev = process.env.NODE_ENV !== 'production';
  if (!isDev && !process.env.FRONTEND_URL) {
    throw new Error('FRONTEND_URL must be set in production');
  }

  const app = await NestFactory.create(AppModule);

  // Behind a proxy (hosting platform), set TRUST_PROXY=1 so rate limits see the real client address.
  if (process.env.TRUST_PROXY) {
    (app.getHttpAdapter().getInstance() as { set: (k: string, v: unknown) => void }).set(
      'trust proxy',
      Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY,
    );
  }

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));

  const allowed = (process.env.FRONTEND_URL ?? 'http://localhost:3001').split(',').map((s) => s.trim());
  app.enableCors({
    origin: (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => {
      cb(null, !origin || allowed.includes(origin) || (isDev && LOCAL_DEV_ORIGIN.test(origin)));
    },
  });

  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
bootstrap();
