import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().default(''),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-only-access-secret-change-in-production-32chars'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-only-refresh-secret-change-in-production-32chars'),
  ACCESS_TOKEN_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default('7d'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  VERCEL: z.string().optional(),
  VERCEL_URL: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment variables');
}

export const env = parsed.data;

export function assertProductionSecrets() {
  if (env.NODE_ENV === 'production') {
    if (!env.MONGODB_URI) {
      throw new Error('MONGODB_URI must be set in production');
    }
    if (
      env.JWT_ACCESS_SECRET.startsWith('dev-only-') ||
      env.JWT_REFRESH_SECRET.startsWith('dev-only-')
    ) {
      throw new Error('Strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set in production');
    }
  }
}

export function getAllowedOrigins(): string[] {
  const origins = new Set<string>();
  env.CLIENT_URL.split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean)
    .forEach((o) => origins.add(o));

  if (env.VERCEL_URL) {
    origins.add(`https://${env.VERCEL_URL.replace(/\/$/, '')}`);
  }
  if (env.NODE_ENV !== 'production') {
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
    origins.add('http://localhost:3000');
  }
  return Array.from(origins);
}
