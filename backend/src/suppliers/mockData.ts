import { SupplierHotel, SupplierName, SupplierScenario } from '../types';

interface CityHotelSeed {
  idSuffix: string;
  name: string;
  basePrice: number;
}

const CITY_CATALOG: Record<string, CityHotelSeed[]> = {
  delhi: [
    { idSuffix: '101', name: 'Connaught Place Residency', basePrice: 3200 },
    { idSuffix: '102', name: 'Aerocity Grand Stay', basePrice: 4100 },
  ],
  mumbai: [
    { idSuffix: '201', name: 'Marine Drive Inn', basePrice: 3800 },
    { idSuffix: '202', name: 'Bandra Bay Suites', basePrice: 4600 },
  ],
  bengaluru: [
    { idSuffix: '301', name: 'Indiranagar Comfort Hotel', basePrice: 2900 },
    { idSuffix: '302', name: 'MG Road Pavilion', basePrice: 3500 },
  ],
  goa: [
    { idSuffix: '401', name: 'Calangute Palm Retreat', basePrice: 3400 },
    { idSuffix: '402', name: 'Anjuna Shore Hotel', basePrice: 4200 },
  ],
};

export function getMockHotelsForSupplier(
  supplier: SupplierName,
  city: string,
  scenario: SupplierScenario = 'normal'
): SupplierHotel[] {
  if (scenario === 'empty') {
    return [];
  }

  const normalizedCity = city.trim().toLowerCase();
  const seeds = CITY_CATALOG[normalizedCity] ?? [
    { idSuffix: '901', name: `${city.trim()} Central Hotel`, basePrice: 3100 },
    { idSuffix: '902', name: `${city.trim()} Heritage Suites`, basePrice: 3900 },
  ];

  const prefix = supplier === 'Supplier A' ? 'A' : 'B';

  return seeds.map((seed, index) => {
    let price = seed.basePrice;

    if (scenario === 'cheaper') {
      price = 2100 + index * 400;
    } else if (scenario === 'expensive') {
      price = 4800 + index * 500;
    } else if (scenario === 'same-price') {
      price = 2500 + index * 600;
    } else {
      // In normal mode, Supplier B is slightly cheaper on the first hotel by default
      const supplierOffset = supplier === 'Supplier A' ? 0 : -250;
      price = seed.basePrice + supplierOffset;
    }

    return {
      hotelId: `${prefix}-${seed.idSuffix}`,
      name: `${seed.name} (${supplier})`,
      price,
    };
  });
}
