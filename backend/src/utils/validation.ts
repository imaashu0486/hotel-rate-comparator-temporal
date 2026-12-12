import { SearchHotelsInput, SupplierScenario } from '../types';

const VALID_SCENARIOS: ReadonlySet<string> = new Set<SupplierScenario>([
  'normal',
  'cheaper',
  'expensive',
  'same-price',
  'delay',
  'timeout',
  'empty',
  'error',
  'fail-twice',
]);

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  return parsed.toISOString().slice(0, 10) === value;
}

export interface ValidationResult {
  valid: boolean;
  data?: SearchHotelsInput;
  error?: string;
}

export function validateSearchInput(body: unknown): ValidationResult {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }

  const record = body as Record<string, unknown>;
  const rawCity = record.city;
  const rawCheckIn = record.checkIn;
  const rawCheckOut = record.checkOut;

  if (typeof rawCity !== 'string' || rawCity.trim().length === 0) {
    return { valid: false, error: 'City is required.' };
  }

  const city = rawCity.trim();
  if (city.length < 2 || city.length > 100) {
    return { valid: false, error: 'City must be between 2 and 100 characters.' };
  }

  if (typeof rawCheckIn !== 'string' || !isValidIsoDate(rawCheckIn)) {
    return { valid: false, error: 'Check-in date must be a valid YYYY-MM-DD date.' };
  }

  if (typeof rawCheckOut !== 'string' || !isValidIsoDate(rawCheckOut)) {
    return { valid: false, error: 'Check-out date must be a valid YYYY-MM-DD date.' };
  }

  if (rawCheckOut <= rawCheckIn) {
    return { valid: false, error: 'Check-out date must be after check-in date.' };
  }

  let scenarioA: SupplierScenario | undefined;
  if (record.scenarioA !== undefined) {
    if (typeof record.scenarioA !== 'string' || !VALID_SCENARIOS.has(record.scenarioA)) {
      return { valid: false, error: 'Invalid scenarioA value.' };
    }
    scenarioA = record.scenarioA as SupplierScenario;
  }

  let scenarioB: SupplierScenario | undefined;
  if (record.scenarioB !== undefined) {
    if (typeof record.scenarioB !== 'string' || !VALID_SCENARIOS.has(record.scenarioB)) {
      return { valid: false, error: 'Invalid scenarioB value.' };
    }
    scenarioB = record.scenarioB as SupplierScenario;
  }

  return {
    valid: true,
    data: {
      city,
      checkIn: rawCheckIn,
      checkOut: rawCheckOut,
      scenarioA,
      scenarioB,
    },
  };
}
