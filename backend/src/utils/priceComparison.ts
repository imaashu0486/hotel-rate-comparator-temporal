import { HotelComparisonResult, SupplierHotel, SupplierName } from '../types';

export interface SupplierResultsPair {
  supplierA: SupplierHotel[];
  supplierB: SupplierHotel[];
}

function isValidHotel(hotel: SupplierHotel): boolean {
  return (
    Boolean(hotel.hotelId) &&
    Boolean(hotel.name) &&
    typeof hotel.price === 'number' &&
    Number.isFinite(hotel.price) &&
    hotel.price > 0
  );
}

/**
 * Compares valid hotels from Supplier A and Supplier B and selects the cheapest.
 * Tie-breaking rules:
 * 1. Lower price wins.
 * 2. Supplier A wins over Supplier B on identical prices.
 * 3. Within the same supplier, lexicographically smaller hotelId wins.
 */
export function selectCheapestHotel(results: SupplierResultsPair): HotelComparisonResult | null {
  const candidates: HotelComparisonResult[] = [];

  const collect = (hotels: SupplierHotel[], supplier: SupplierName): void => {
    for (const hotel of hotels) {
      if (isValidHotel(hotel)) {
        candidates.push({
          hotelId: hotel.hotelId,
          name: hotel.name,
          price: hotel.price,
          supplier,
        });
      }
    }
  };

  collect(results.supplierA, 'Supplier A');
  collect(results.supplierB, 'Supplier B');

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((left, right) => {
    if (left.price !== right.price) {
      return left.price - right.price;
    }
    if (left.supplier !== right.supplier) {
      return left.supplier === 'Supplier A' ? -1 : 1;
    }
    return left.hotelId.localeCompare(right.hotelId);
  });

  return candidates[0];
}
