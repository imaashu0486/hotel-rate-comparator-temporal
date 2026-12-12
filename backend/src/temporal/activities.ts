import { ApplicationFailure, CancelledFailure, Context } from '@temporalio/activity';
import { SupplierActivityInput, SupplierHotel } from '../types';

const DEFAULT_SUPPLIER_BASE_URL = 'http://localhost:3001';
const HEARTBEAT_INTERVAL_MS = 500;

export function createActivities(baseUrl: string = process.env.SUPPLIER_BASE_URL ?? DEFAULT_SUPPLIER_BASE_URL) {
  const normalizedBaseUrl = baseUrl.replace(/\/$/, '');

  return {
    async fetchSupplierHotels(input: SupplierActivityInput): Promise<SupplierHotel[]> {
      const ctx = Context.current();
      const endpoint = input.supplier === 'Supplier A' ? '/supplierA/hotels' : '/supplierB/hotels';

      const params = new URLSearchParams({
        city: input.city,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        requestId: input.requestId,
      });

      if (input.scenario) {
        params.set('scenario', input.scenario);
      }

      const url = `${normalizedBaseUrl}${endpoint}?${params.toString()}`;

      ctx.heartbeat({ supplier: input.supplier, status: 'started' });
      const heartbeatTimer = setInterval(() => {
        if (!ctx.cancellationSignal.aborted) {
          ctx.heartbeat({ supplier: input.supplier, status: 'waiting' });
        }
      }, HEARTBEAT_INTERVAL_MS);

      try {
        const response = await fetch(url, {
          method: 'GET',
          signal: ctx.cancellationSignal,
        });

        if (response.status >= 400 && response.status < 500) {
          const text = await response.text();
          throw ApplicationFailure.nonRetryable(
            `${input.supplier} rejected request (${response.status}): ${text}`,
            'VALIDATION_ERROR'
          );
        }

        if (!response.ok) {
          const text = await response.text();
          throw new Error(`${input.supplier} returned HTTP ${response.status}: ${text}`);
        }

        const data = (await response.json()) as unknown;
        if (!Array.isArray(data)) {
          throw new Error(`${input.supplier} returned invalid payload (expected array).`);
        }

        return data as SupplierHotel[];
      } catch (error) {
        if (ctx.cancellationSignal.aborted) {
          throw new CancelledFailure(`${input.supplier} request cancelled`);
        }
        throw error;
      } finally {
        clearInterval(heartbeatTimer);
      }
    },
  };
}
