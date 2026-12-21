import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { connectDB } from './config/db';
import { assertProductionSecrets, getAllowedOrigins } from './config/env';
import apiRouter from './routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

assertProductionSecrets();

const app = express();

// Vercel / reverse proxy trust for accurate client IP & rate limiting
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const allowedOrigins = getAllowedOrigins();
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/$/, '');
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      // Allow Vercel preview deployments when running on Vercel
      if (process.env.VERCEL && /\.vercel\.app$/.test(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// Health probe responds even if DB is disconnected (reports database state)
app.get('/api/v1/health', async (req, res, next) => {
  try {
    await connectDB().catch(() => undefined);
    next();
  } catch (err) {
    next(err);
  }
});

// Ensure cached MongoDB connection before all other API routes (serverless-safe)
app.use('/api/v1', async (req, res, next) => {
  if (req.path === '/health') return next();
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

app.use('/api/v1', apiRouter);

app.use('/api', notFoundHandler);
app.use(errorHandler);

export default app;
