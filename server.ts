/**
 * Full-Stack Server Entry Point
 * Hosts Express REST API and mounts Vite middleware in development.
 */

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { apiRouter } from './server/routes/api';
import { startWeeklyWebWatchScheduler } from './server/services/webWatchEngine';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProd = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT || 3000;

async function startServer() {
  const app = express();

  // Payload parsing middlewares with generous limits for batch dataset migrations
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // Internal logging for API requests
  app.use((req, res, next) => {
    if (req.url.startsWith('/api/')) {
      const start = Date.now();
      res.on('finish', () => {
        console.log(`[API ${req.method}] ${req.url} - ${res.statusCode} (${Date.now() - start}ms)`);
      });
    }
    next();
  });

  // Mount API router
  app.use('/api/v1', apiRouter);
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Development: Vite middleware mode / Production: Static distribution
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`[ICC Server] Observatoire ICC running on http://0.0.0.0:${PORT}`);
    console.log(`[ICC Server] REST API endpoint: http://0.0.0.0:${PORT}/api/v1/health`);
    startWeeklyWebWatchScheduler();
  });
}

startServer().catch((err) => {
  console.error('[ICC Server] Fatal startup error:', err);
  process.exit(1);
});
