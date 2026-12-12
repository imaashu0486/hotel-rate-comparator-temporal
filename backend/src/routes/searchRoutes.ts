import crypto from 'crypto';
import { Request, Response, Router } from 'express';
import { Client, WorkflowFailedError, WorkflowHandle } from '@temporalio/client';
import { compareHotelRatesWorkflow } from '../temporal/workflows';
import { getTemporalClient } from '../temporal/client';
import { validateSearchInput } from '../utils/validation';

export interface SearchRouterOptions {
  getClient?: () => Promise<Client>;
  taskQueue?: string;
}

function isWorkflowCancelledError(error: unknown): boolean {
  if (error instanceof WorkflowFailedError) {
    const cause = error.cause;
    if (cause && (cause.name === 'CancelledFailure' || cause.message.toLowerCase().includes('cancel'))) {
      return true;
    }
  }
  if (error instanceof Error && error.name === 'CancelledFailure') {
    return true;
  }
  return false;
}

function sanitizeSearchId(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function createSearchRouter(options: SearchRouterOptions = {}): Router {
  const router = Router();
  const resolveClient = options.getClient ?? getTemporalClient;
  const taskQueue = options.taskQueue ?? process.env.TEMPORAL_TASK_QUEUE ?? 'hotel-rate-comparison';
  const activeHandles = new Map<string, WorkflowHandle<typeof compareHotelRatesWorkflow>>();
  const inFlightSearches = new Set<string>();
  const pendingCancellations = new Set<string>();

  router.post('/api/search-hotels', async (req: Request, res: Response): Promise<void> => {
    const validation = validateSearchInput(req.body);
    if (!validation.valid || !validation.data) {
      res.status(400).json({
        error: validation.error ?? 'Invalid search input.',
        code: 'INVALID_INPUT',
      });
      return;
    }

    const clientSearchId = sanitizeSearchId((req.body as Record<string, unknown>).searchId);
    const searchKey = clientSearchId ?? crypto.randomUUID();
    const workflowId = `hotel-search-${searchKey}`;

    let handle: WorkflowHandle<typeof compareHotelRatesWorkflow> | null = null;
    let responseCompleted = false;
    let cancelRequested = false;

    inFlightSearches.add(searchKey);

    const requestWorkflowCancel = (): void => {
      if (cancelRequested || responseCompleted) {
        return;
      }
      cancelRequested = true;
      pendingCancellations.add(searchKey);
      if (handle) {
        void handle.cancel().catch(() => undefined);
      }
    };

    res.on('close', () => {
      if (!responseCompleted && !res.writableFinished) {
        requestWorkflowCancel();
      }
    });

    try {
      const client = await resolveClient();
      handle = await client.workflow.start(compareHotelRatesWorkflow, {
        taskQueue,
        workflowId,
        args: [validation.data, workflowId],
      });

      activeHandles.set(searchKey, handle);

      if (cancelRequested || pendingCancellations.has(searchKey)) {
        cancelRequested = true;
        pendingCancellations.delete(searchKey);
        await handle.cancel().catch(() => undefined);
      }

      const result = await handle.result();
      responseCompleted = true;

      if (res.writableEnded) {
        return;
      }

      if (result.status === 'no_hotels') {
        res.status(404).json({
          error: result.message,
          code: 'NO_HOTELS_FOUND',
        });
        return;
      }

      res.status(200).json(result.hotel);
    } catch (error) {
      responseCompleted = true;
      if (res.writableEnded) {
        return;
      }

      if (cancelRequested || isWorkflowCancelledError(error)) {
        res.status(499).json({
          error: 'Search was cancelled.',
          code: 'SEARCH_CANCELLED',
        });
        return;
      }

      if (error instanceof WorkflowFailedError) {
        res.status(502).json({
          error: 'Unable to fetch hotel rates from suppliers. Please try again.',
          code: 'SUPPLIERS_FAILED',
        });
        return;
      }

      res.status(503).json({
        error: 'Hotel search orchestration service is currently unavailable.',
        code: 'SERVICE_UNAVAILABLE',
      });
    } finally {
      activeHandles.delete(searchKey);
      inFlightSearches.delete(searchKey);
      pendingCancellations.delete(searchKey);
    }
  });

  router.post('/api/search-hotels/:searchId/cancel', async (req: Request, res: Response): Promise<void> => {
    const searchId = sanitizeSearchId(req.params.searchId);
    if (!searchId) {
      res.status(400).json({ error: 'Invalid searchId.', code: 'INVALID_INPUT' });
      return;
    }

    if (inFlightSearches.has(searchId)) {
      pendingCancellations.add(searchId);
    }

    const activeHandle = activeHandles.get(searchId);
    if (activeHandle) {
      try {
        await activeHandle.cancel();
      } catch {
        // Workflow may have already completed
      }
      res.status(200).json({ cancelled: true, workflowId: `hotel-search-${searchId}` });
      return;
    }

    if (inFlightSearches.has(searchId)) {
      res.status(200).json({ cancelled: true, workflowId: `hotel-search-${searchId}` });
      return;
    }

    try {
      const client = await resolveClient();
      const handle = client.workflow.getHandle(`hotel-search-${searchId}`);
      await handle.cancel();
      res.status(200).json({ cancelled: true, workflowId: `hotel-search-${searchId}` });
    } catch {
      res.status(200).json({ cancelled: false, workflowId: `hotel-search-${searchId}` });
    }
  });

  return router;
}
