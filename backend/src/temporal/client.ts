import { Client, Connection } from '@temporalio/client';

let cachedClient: Client | null = null;
let cachedConnection: Connection | null = null;

export async function getTemporalClient(): Promise<Client> {
  if (cachedClient) {
    return cachedClient;
  }

  const address = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233';
  const namespace = process.env.TEMPORAL_NAMESPACE ?? 'default';

  cachedConnection = await Connection.connect({ address });
  cachedClient = new Client({
    connection: cachedConnection,
    namespace,
  });

  return cachedClient;
}

export async function closeTemporalClient(): Promise<void> {
  if (cachedConnection) {
    await cachedConnection.close();
    cachedConnection = null;
    cachedClient = null;
  }
}
