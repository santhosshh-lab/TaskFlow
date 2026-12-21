import app from './app';
import { connectDB } from './config/db';
import { env } from './config/env';

async function start() {
  try {
    if (env.MONGODB_URI) {
      await connectDB();
      console.log('[TaskFlow API] Connected to MongoDB');
    } else {
      console.warn(
        '[TaskFlow API] WARNING: MONGODB_URI is not set. Add it to .env to enable database routes.'
      );
    }

    app.listen(env.PORT, () => {
      console.log(`[TaskFlow API] Listening on http://localhost:${env.PORT}`);
      console.log(`[TaskFlow API] Health check: http://localhost:${env.PORT}/api/v1/health`);
    });
  } catch (err) {
    console.error('[TaskFlow API] Failed to start server:', err);
    process.exit(1);
  }
}

start();
