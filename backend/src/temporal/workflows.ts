import {
  ActivityCancellationType,
  ApplicationFailure,
  CancellationScope,
  isCancellation,
  proxyActivities,
} from '@temporalio/workflow';
import type { createActivities } from './activities';
import {
  SearchHotelsInput,
  SupplierActivityInput,
  SupplierOutcome,
  WorkflowSearchResult,
} from '../types';
import { selectCheapestHotel } from '../utils/priceComparison';

const SUPPLIER_DEADLINE_MS = 5000;

const { fetchSupplierHotels } = proxyActivities<ReturnType<typeof createActivities>>({
  startToCloseTimeout: '6 seconds',
  heartbeatTimeout: '2 seconds',
  cancellationType: ActivityCancellationType.WAIT_CANCELLATION_COMPLETED,
  retry: {
    initialInterval: '200ms',
    backoffCoefficient: 2,
    maximumInterval: '1s',
    maximumAttempts: 3,
    nonRetryableErrorTypes: ['VALIDATION_ERROR'],
  },
});

async function executeSupplierWithDeadline(
  input: SupplierActivityInput
): Promise<SupplierOutcome> {
  try {
    const hotels = await CancellationScope.withTimeout(SUPPLIER_DEADLINE_MS, () =>
      fetchSupplierHotels(input)
    );
    return {
      supplier: input.supplier,
      ok: true,
      hotels,
    };
  } catch (error) {
    // Propagate parent workflow cancellation so the workflow stops gracefully
    if (CancellationScope.current().consideredCancelled && isCancellation(error)) {
      throw error;
    }

    const message = error instanceof Error ? error.message : 'Supplier request failed';
    return {
      supplier: input.supplier,
      ok: false,
      hotels: [],
      errorMessage: message,
    };
  }
}

export async function compareHotelRatesWorkflow(
  input: SearchHotelsInput,
  requestId: string
): Promise<WorkflowSearchResult> {
  const [outcomeA, outcomeB] = await Promise.all([
    executeSupplierWithDeadline({
      supplier: 'Supplier A',
      city: input.city,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      requestId,
      scenario: input.scenarioA,
    }),
    executeSupplierWithDeadline({
      supplier: 'Supplier B',
      city: input.city,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      requestId,
      scenario: input.scenarioB,
    }),
  ]);

  if (!outcomeA.ok && !outcomeB.ok) {
    throw ApplicationFailure.nonRetryable(
      `Both hotel suppliers failed (${outcomeA.errorMessage ?? 'Supplier A error'}; ${outcomeB.errorMessage ?? 'Supplier B error'})`,
      'SUPPLIERS_FAILED'
    );
  }

  const cheapestHotel = selectCheapestHotel({
    supplierA: outcomeA.ok ? outcomeA.hotels : [],
    supplierB: outcomeB.ok ? outcomeB.hotels : [],
  });

  if (!cheapestHotel) {
    return {
      status: 'no_hotels',
      message: 'No hotels found',
    };
  }

  return {
    status: 'found',
    hotel: cheapestHotel,
  };
}
