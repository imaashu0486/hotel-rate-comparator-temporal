import { describe, expect, it } from 'vitest';
import { selectCheapestHotel } from '../src/utils/priceComparison';
import { validateSearchInput } from '../src/utils/validation';

describe('validateSearchInput', () => {
  it('accepts valid search input', () => {
    const result = validateSearchInput({
      city: 'Delhi',
      checkIn: '2027-01-10',
      checkOut: '2027-01-12',
    });

    expect(result.valid).toBe(true);
    expect(result.data).toEqual({
      city: 'Delhi',
      checkIn: '2027-01-10',
      checkOut: '2027-01-12',
      scenarioA: undefined,
      scenarioB: undefined,
    });
  });

  it('rejects empty city', () => {
    const result = validateSearchInput({
      city: '   ',
      checkIn: '2027-01-10',
      checkOut: '2027-01-12',
    });

    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/city/i);
  });

  it('rejects check-out date on or before check-in date', () => {
    const sameDay = validateSearchInput({
      city: 'Delhi',
      checkIn: '2027-01-10',
      checkOut: '2027-01-10',
    });
    expect(sameDay.valid).toBe(false);

    const earlier = validateSearchInput({
      city: 'Delhi',
      checkIn: '2027-01-12',
      checkOut: '2027-01-10',
    });
    expect(earlier.valid).toBe(false);
  });

  it('rejects invalid date formats', () => {
    const result = validateSearchInput({
      city: 'Delhi',
      checkIn: '2027-02-30',
      checkOut: '2027-03-02',
    });

    expect(result.valid).toBe(false);
  });
});

describe('selectCheapestHotel', () => {
  it('selects Supplier A when Supplier A has the lower price', () => {
    const cheapest = selectCheapestHotel({
      supplierA: [{ hotelId: 'A-1', name: 'Hotel A', price: 2200 }],
      supplierB: [{ hotelId: 'B-1', name: 'Hotel B', price: 2800 }],
    });

    expect(cheapest).toEqual({
      hotelId: 'A-1',
      name: 'Hotel A',
      price: 2200,
      supplier: 'Supplier A',
    });
  });

  it('selects Supplier B when Supplier B has the lower price', () => {
    const cheapest = selectCheapestHotel({
      supplierA: [{ hotelId: 'A-1', name: 'Hotel A', price: 3200 }],
      supplierB: [{ hotelId: 'B-1', name: 'Hotel B', price: 2400 }],
    });

    expect(cheapest).toEqual({
      hotelId: 'B-1',
      name: 'Hotel B',
      price: 2400,
      supplier: 'Supplier B',
    });
  });

  it('selects Supplier A deterministically when both suppliers offer the same cheapest price', () => {
    const cheapest = selectCheapestHotel({
      supplierA: [{ hotelId: 'A-2', name: 'Hotel A', price: 2500 }],
      supplierB: [{ hotelId: 'B-1', name: 'Hotel B', price: 2500 }],
    });

    expect(cheapest).toEqual({
      hotelId: 'A-2',
      name: 'Hotel A',
      price: 2500,
      supplier: 'Supplier A',
    });
  });

  it('breaks ties within the same supplier deterministically by hotelId', () => {
    const cheapest = selectCheapestHotel({
      supplierA: [
        { hotelId: 'A-200', name: 'Hotel Second', price: 2500 },
        { hotelId: 'A-100', name: 'Hotel First', price: 2500 },
      ],
      supplierB: [],
    });

    expect(cheapest?.hotelId).toBe('A-100');
  });

  it('returns null when both suppliers return empty lists', () => {
    const cheapest = selectCheapestHotel({
      supplierA: [],
      supplierB: [],
    });

    expect(cheapest).toBeNull();
  });
});
