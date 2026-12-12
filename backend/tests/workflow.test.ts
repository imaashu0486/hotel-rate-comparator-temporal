import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CancelledFailure, Context } from '@temporalio/activity';
import { WorkflowFailedError } from '@temporalio/client';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';
import { compareHotelRatesWorkflow } from '../src/temporal/workflows';
import { SearchHotelsInput, SupplierActivityInput, SupplierHotel } from '../src/types';

const TASK_QUEUE = 'test-hotel-rate-comparison';

const BASE_INPUT: SearchHotelsInput = {
  city: 'Delhi',
  checkIn: '2027-01-10',
  checkOut: '2027-01-12',
};

describe('compareHotelRatesWorkflow (Temporal TestWorkflowEnvironment)', () => {
  let testEnv: TestWorkflowEnvironment;

  beforeAll(async () => {
    testEnv = await TestWorkflowEnvironment.createLocal();
  });

  afterAll(async () => {
    await testEnv?.teardown();
  });

  async function runWithMockActivity(
    fetchSupplierHotels: (input: SupplierActivityInput) => Promise<SupplierHotel[]>,
    workflowId: string
  ) {
    const worker = await Worker.create({
      connection: testEnv.nativeConnection,
      taskQueue: TASK_QUEUE,
      workflowsPath: path.resolve(__dirname, '../dist/temporal/workflows.js'),
      activities: { fetchSupplierHotels },
    });

    return worker.runUntil(
      testEnv.client.workflow.execute(compareHotelRatesWorkflow, {
        taskQueue: TASK_QUEUE,
        workflowId,
        args: [BASE_INPUT, workflowId],
      })
    );
  }

  it('Scenario 1: returns Supplier A result when Supplier A is cheaper and runs suppliers concurrently', async () => {
    let activeCalls = 0;
    let maxConcurrentCalls = 0;

    const result = await runWithMockActivity(async (input) => {
      activeCalls += 1;
      maxConcurrentCalls = Math.max(maxConcurrentCalls, activeCalls);
      await new Promise((resolve) => setTimeout(resolve, 30));
      activeCalls -= 1;

      if (input.supplier === 'Supplier A') {
        return [{ hotelId: 'A-1', name: 'Budget Stay A', price: 2100 }];
      }
      return [{ hotelId: 'B-1', name: 'Luxury Stay B', price: 3400 }];
    }, 'wf-scenario-1');

    expect(maxConcurrentCalls).toBe(2);
    expect(result).toEqual({
      status: 'found',
      hotel: {
        hotelId: 'A-1',
        name: 'Budget Stay A',
        price: 2100,
        supplier: 'Supplier A',
      },
    });
  });

  it('Scenario 2: returns Supplier B result when Supplier B is cheaper', async () => {
    const result = await runWithMockActivity(async (input) => {
      if (input.supplier === 'Supplier A') {
        return [{ hotelId: 'A-1', name: 'Hotel A', price: 3900 }];
      }
      return [{ hotelId: 'B-1', name: 'Hotel B', price: 2400 }];
    }, 'wf-scenario-2');

    expect(result).toEqual({
      status: 'found',
      hotel: {
        hotelId: 'B-1',
        name: 'Hotel B',
        price: 2400,
        supplier: 'Supplier B',
      },
    });
  });

  it('Scenario 3: selects Supplier A deterministically when both return the same cheapest price', async () => {
    const result = await runWithMockActivity(async (input) => {
      if (input.supplier === 'Supplier A') {
        return [{ hotelId: 'A-1', name: 'Hotel A', price: 2500 }];
      }
      return [{ hotelId: 'B-1', name: 'Hotel B', price: 2500 }];
    }, 'wf-scenario-3');

    expect(result).toEqual({
      status: 'found',
      hotel: {
        hotelId: 'A-1',
        name: 'Hotel A',
        price: 2500,
        supplier: 'Supplier A',
      },
    });
  });

  it('Scenario 4: returns Supplier B result when Supplier A fails', async () => {
    const result = await runWithMockActivity(async (input) => {
      if (input.supplier === 'Supplier A') {
        throw new Error('Supplier A 500 error');
      }
      return [{ hotelId: 'B-1', name: 'Reliable Hotel B', price: 2900 }];
    }, 'wf-scenario-4');

    expect(result).toEqual({
      status: 'found',
      hotel: {
        hotelId: 'B-1',
        name: 'Reliable Hotel B',
        price: 2900,
        supplier: 'Supplier B',
      },
    });
  });

  it('Scenario 5: throws meaningful error when both suppliers fail', async () => {
    await expect(
      runWithMockActivity(async (input) => {
        throw new Error(`${input.supplier} unavailable`);
      }, 'wf-scenario-5')
    ).rejects.toThrow(WorkflowFailedError);
  });

  it('Scenario 6: uses available result when one supplier returns an empty list', async () => {
    const result = await runWithMockActivity(async (input) => {
      if (input.supplier === 'Supplier A') {
        return [];
      }
      return [{ hotelId: 'B-1', name: 'Only Available Hotel', price: 3100 }];
    }, 'wf-scenario-6');

    expect(result).toEqual({
      status: 'found',
      hotel: {
        hotelId: 'B-1',
        name: 'Only Available Hotel',
        price: 3100,
        supplier: 'Supplier B',
      },
    });
  });

  it('Scenario 7: returns "No hotels found" when both suppliers return empty lists', async () => {
    const result = await runWithMockActivity(async () => [], 'wf-scenario-7');

    expect(result).toEqual({
      status: 'no_hotels',
      message: 'No hotels found',
    });
  });

  it('Scenario 8: cancels slow supplier (>5s) and returns the fast supplier result', async () => {
    let slowActivityCancelled = false;

    const result = await runWithMockActivity(async (input) => {
      if (input.supplier === 'Supplier B') {
        return [{ hotelId: 'B-1', name: 'Fast Hotel B', price: 2700 }];
      }

      const ctx = Context.current();
      const heartbeatTimer = setInterval(() => {
        if (!ctx.cancellationSignal.aborted) {
          ctx.heartbeat();
        }
      }, 200);

      try {
        await new Promise<void>((_resolve, reject) => {
          ctx.cancellationSignal.addEventListener('abort', () => {
            slowActivityCancelled = true;
            reject(new CancelledFailure('Aborted due to 5s deadline'));
          });
        });
        return [];
      } finally {
        clearInterval(heartbeatTimer);
      }
    }, 'wf-scenario-8');

    expect(slowActivityCancelled).toBe(true);
    expect(result).toEqual({
      status: 'found',
      hotel: {
        hotelId: 'B-1',
        name: 'Fast Hotel B',
        price: 2700,
        supplier: 'Supplier B',
      },
    });
  });

  it('Scenario 9: succeeds when Supplier A fails twice before succeeding on 3rd attempt', async () => {
    let supplierAAttempts = 0;

    const result = await runWithMockActivity(async (input) => {
      if (input.supplier === 'Supplier A') {
        supplierAAttempts += 1;
        if (supplierAAttempts <= 2) {
          throw new Error(`Transient error attempt ${supplierAAttempts}`);
        }
        return [{ hotelId: 'A-1', name: 'Recovered Hotel A', price: 1950 }];
      }
      return [{ hotelId: 'B-1', name: 'Hotel B', price: 3200 }];
    }, 'wf-scenario-9');

    expect(supplierAAttempts).toBe(3);
    expect(result).toEqual({
      status: 'found',
      hotel: {
        hotelId: 'A-1',
        name: 'Recovered Hotel A',
        price: 1950,
        supplier: 'Supplier A',
      },
    });
  });

  it('Scenario 10: stops workflow gracefully when user cancels midway', async () => {
    let cancelledActivities = 0;
    let bothStartedResolve!: () => void;
    const bothStarted = new Promise<void>((resolve) => {
      bothStartedResolve = resolve;
    });
    let startedCount = 0;

    const worker = await Worker.create({
      connection: testEnv.nativeConnection,
      taskQueue: TASK_QUEUE,
      workflowsPath: path.resolve(__dirname, '../dist/temporal/workflows.js'),
      activities: {
        fetchSupplierHotels: async () => {
          const ctx = Context.current();
          startedCount += 1;
          if (startedCount === 2) {
            bothStartedResolve();
          }
          const heartbeatTimer = setInterval(() => {
            if (!ctx.cancellationSignal.aborted) {
              ctx.heartbeat();
            }
          }, 200);

          try {
            await new Promise<void>((_resolve, reject) => {
              ctx.cancellationSignal.addEventListener('abort', () => {
                cancelledActivities += 1;
                reject(new CancelledFailure('Activity cancelled by user'));
              });
            });
            return [];
          } finally {
            clearInterval(heartbeatTimer);
          }
        },
      },
    });

    await worker.runUntil(async () => {
      const handle = await testEnv.client.workflow.start(compareHotelRatesWorkflow, {
        taskQueue: TASK_QUEUE,
        workflowId: 'wf-scenario-10',
        args: [BASE_INPUT, 'wf-scenario-10'],
      });

      await bothStarted;
      await handle.cancel();

      await expect(handle.result()).rejects.toThrow(WorkflowFailedError);
      const description = await handle.describe();
      expect(description.status.name).toBe('CANCELLED');
    });

    expect(cancelledActivities).toBe(2);
  });
});
