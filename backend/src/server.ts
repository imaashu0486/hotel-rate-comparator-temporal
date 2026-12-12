import cors from 'cors';
import dotenv from 'dotenv';
import express, { Express } from 'express';
import path from 'path';
import { createSearchRouter, SearchRouterOptions } from './routes/searchRoutes';
import { createSupplierRouter } from './suppliers/supplierRoutes';
import { closeTemporalClient } from './temporal/client';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

export function createApp(options: SearchRouterOptions = {}): Express {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(createSupplierRouter());
  app.use(createSearchRouter(options));

  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3001);
  const app = createApp();

  const server = app.listen(port, () => {
    console.log(`Backend server listening on http://localhost:${port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await closeTemporalClient();
      process.exit(0);
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
