import dotenv from 'dotenv';
import path from 'path';
import { NativeConnection, Worker } from '@temporalio/worker';
import { createActivities } from './activities';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

export const TASK_QUEUE = process.env.TEMPORAL_TASK_QUEUE ?? 'hotel-rate-comparison';

async function runWorker(): Promise<void> {
  const temporalAddress = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233';
  const namespace = process.env.TEMPORAL_NAMESPACE ?? 'default';

  const connection = await NativeConnection.connect({
    address: temporalAddress,
  });

  const worker = await Worker.create({
    connection,
    namespace,
    taskQueue: TASK_QUEUE,
    workflowsPath: require.resolve('./workflows'),
    activities: createActivities(process.env.SUPPLIER_BASE_URL),
  });

  console.log(`Temporal worker started on task queue "${TASK_QUEUE}" (${temporalAddress})`);

  const shutdown = async () => {
    console.log('Shutting down Temporal worker...');
    worker.shutdown();
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  try {
    await worker.run();
  } finally {
    await connection.close();
  }
}

if (require.main === module) {
  runWorker().catch((error) => {
    console.error('Temporal worker failed:', error);
    process.exit(1);
  });
}
