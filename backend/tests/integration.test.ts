import http from 'http';
import path from 'path';
import { AddressInfo } from 'net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WorkflowFailedError } from '@temporalio/client';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';
import { createApp } from '../src/server';
import { resetSupplierAttemptTracker } from '../src/suppliers/supplierRoutes';
import { createActivities } from '../src/temporal/activities';

const TASK_QUEUE = 'integration-hotel-rate-comparison';

describe('End-to-end API -> Temporal Workflow -> HTTP Supplier integration', () => {
  let testEnv: TestWorkflowEnvironment;
  let server: http.Server;
  let baseUrl: string;
  let worker: Worker;
  let workerPromise: Promise<void>;

  beforeAll(async () => {
    testEnv = await TestWorkflowEnvironment.createLocal();

    const app = createApp({
      getClient: async () => testEnv.client,
      taskQueue: TASK_QUEUE,
    });

    server = app.listen(0);
    await new Promise<void>((resolve) => {
      server.once('listening', () => resolve());
    });

    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;

    worker = await Worker.create({
      connection: testEnv.nativeConnection,
      taskQueue: TASK_QUEUE,
      workflowsPath: path.resolve(__dirname, '../dist/temporal/workflows.js'),
      activities: createActivities(baseUrl),
    });

    workerPromise = worker.run();
  });

  beforeEach(() => {
    resetSupplierAttemptTracker();
  });

  afterAll(async () => {
    worker?.shutdown();
    await workerPromise;
    await new Promise<void>((resolve) => {
      server?.close(() => resolve());
    });
    await testEnv?.teardown();
  });

  it('compares real HTTP supplier responses and returns cheapest hotel', async () => {
    const response = await fetch(`${baseUrl}/api/search-hotels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        city: 'Delhi',
        checkIn: '2027-01-10',
        checkOut: '2027-01-12',
        scenarioA: 'expensive',
        scenarioB: 'cheaper',
      }),
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      hotelId: string;
      name: string;
      price: number;
      supplier: string;
    };
    expect(body.supplier).toBe('Supplier B');
    expect(body.price).toBe(2100);
  });

  it('retries Supplier A twice over HTTP and succeeds on 3rd attempt', async () => {
    const response = await fetch(`${baseUrl}/api/search-hotels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        city: 'Delhi',
        checkIn: '2027-01-10',
        checkOut: '2027-01-12',
        scenarioA: 'fail-twice',
        scenarioB: 'expensive',
      }),
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as { supplier: string; price: number };
    expect(body.supplier).toBe('Supplier A');
    expect(body.price).toBe(3200);
  });

  it('cancels slow HTTP supplier (>5s) and returns available supplier', async () => {
    const response = await fetch(`${baseUrl}/api/search-hotels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        city: 'Delhi',
        checkIn: '2027-01-10',
        checkOut: '2027-01-12',
        scenarioA: 'timeout',
        scenarioB: 'normal',
      }),
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as { supplier: string };
    expect(body.supplier).toBe('Supplier B');
  });

  it('cancels running workflow when client aborts the search request', async () => {
    const controller = new AbortController();
    const searchId = 'cancel-integration-test';

    const requestPromise = fetch(`${baseUrl}/api/search-hotels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        city: 'Delhi',
        checkIn: '2027-01-10',
        checkOut: '2027-01-12',
        searchId,
        scenarioA: 'timeout',
        scenarioB: 'timeout',
      }),
      signal: controller.signal,
    });

    // Wait briefly so the workflow and activities are in flight
    await new Promise((resolve) => setTimeout(resolve, 600));
    controller.abort();

    await expect(requestPromise).rejects.toThrow();

    const handle = testEnv.client.workflow.getHandle(`hotel-search-${searchId}`);
    await expect(handle.result()).rejects.toThrow(WorkflowFailedError);

    const description = await handle.describe();
    expect(description.status.name).toBe('CANCELLED');
  });

  it('completes normally when a supplier has a 1.5s delay within the 5s deadline', async () => {
    const response = await fetch(`${baseUrl}/api/search-hotels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        city: 'Delhi',
        checkIn: '2027-01-10',
        checkOut: '2027-01-12',
        scenarioA: 'delay',
        scenarioB: 'expensive',
      }),
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as { supplier: string; price: number };
    expect(body.supplier).toBe('Supplier A');
    expect(body.price).toBe(3200);
  });

  it('propagates cancellation if client disconnects before workflow handle is initialized', async () => {
    const delayedApp = createApp({
      getClient: async () => {
        await new Promise((resolve) => setTimeout(resolve, 250));
        return testEnv.client;
      },
      taskQueue: TASK_QUEUE,
    });

    const delayedServer = delayedApp.listen(0);
    await new Promise<void>((resolve) => {
      delayedServer.once('listening', () => resolve());
    });

    try {
      const delayedAddress = delayedServer.address() as AddressInfo;
      const delayedBaseUrl = `http://127.0.0.1:${delayedAddress.port}`;
      const controller = new AbortController();
      const searchId = 'race-cancel-test';

      const requestPromise = fetch(`${delayedBaseUrl}/api/search-hotels`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: 'Delhi',
          checkIn: '2027-01-10',
          checkOut: '2027-01-12',
          searchId,
          scenarioA: 'timeout',
          scenarioB: 'timeout',
        }),
        signal: controller.signal,
      });

      // Abort before the 250ms getClient delay resolves and handle is created
      await new Promise((resolve) => setTimeout(resolve, 60));
      controller.abort();

      await expect(requestPromise).rejects.toThrow();

      // Wait for delayed workflow start + propagated cancellation
      await new Promise((resolve) => setTimeout(resolve, 400));

      const handle = testEnv.client.workflow.getHandle(`hotel-search-${searchId}`);
      await expect(handle.result()).rejects.toThrow(WorkflowFailedError);

      const description = await handle.describe();
      expect(description.status.name).toBe('CANCELLED');
    } finally {
      await new Promise<void>((resolve) => {
        delayedServer.close(() => resolve());
      });
    }
  });
});
