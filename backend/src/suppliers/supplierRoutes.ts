import { Router, Request, Response } from 'express';
import { SupplierName, SupplierScenario } from '../types';
import { getMockHotelsForSupplier } from './mockData';

const failTwiceAttempts = new Map<string, number>();

export function resetSupplierAttemptTracker(): void {
  failTwiceAttempts.clear();
}

function parseScenario(raw: unknown, fallback: SupplierScenario): SupplierScenario {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const allowed: SupplierScenario[] = [
    'normal',
    'cheaper',
    'expensive',
    'same-price',
    'delay',
    'timeout',
    'empty',
    'error',
    'fail-twice',
  ];
  return allowed.includes(raw as SupplierScenario) ? (raw as SupplierScenario) : fallback;
}

function createSupplierHandler(supplier: SupplierName, envFallbackKey: string) {
  return (req: Request, res: Response): void => {
    const city = typeof req.query.city === 'string' && req.query.city.trim() ? req.query.city.trim() : 'Delhi';
    const requestId = typeof req.query.requestId === 'string' && req.query.requestId ? req.query.requestId : 'default';
    const envDefault = parseScenario(process.env[envFallbackKey], 'normal');
    const scenario = parseScenario(req.query.scenario, envDefault);

    if (scenario === 'error') {
      res.status(500).json({ error: `${supplier} simulated server error` });
      return;
    }

    if (scenario === 'fail-twice') {
      const key = `${supplier}:${requestId}`;
      const currentAttempt = (failTwiceAttempts.get(key) ?? 0) + 1;
      failTwiceAttempts.set(key, currentAttempt);

      if (currentAttempt <= 2) {
        res.status(500).json({
          error: `${supplier} temporary failure on attempt ${currentAttempt}`,
          attempt: currentAttempt,
        });
        return;
      }

      // Clean up after succeeding on 3rd+ attempt to avoid unbounded map growth
      failTwiceAttempts.delete(key);
    }

    const delayMs = scenario === 'timeout' ? 8000 : scenario === 'delay' ? 1500 : 0;

    if (delayMs === 0) {
      res.json(getMockHotelsForSupplier(supplier, city, scenario));
      return;
    }

    let aborted = false;
    const timer = setTimeout(() => {
      if (!aborted && !res.writableEnded) {
        res.json(getMockHotelsForSupplier(supplier, city, scenario));
      }
    }, delayMs);

    res.on('close', () => {
      if (!res.writableFinished) {
        aborted = true;
        clearTimeout(timer);
      }
    });
  };
}

export function createSupplierRouter(): Router {
  const router = Router();
  router.get('/supplierA/hotels', createSupplierHandler('Supplier A', 'SUPPLIER_A_SCENARIO'));
  router.get('/supplierB/hotels', createSupplierHandler('Supplier B', 'SUPPLIER_B_SCENARIO'));
  return router;
}
