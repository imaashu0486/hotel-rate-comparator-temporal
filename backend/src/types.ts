export type SupplierName = 'Supplier A' | 'Supplier B';

export type SupplierScenario =
  | 'normal'
  | 'cheaper'
  | 'expensive'
  | 'same-price'
  | 'delay'
  | 'timeout'
  | 'empty'
  | 'error'
  | 'fail-twice';

export interface SupplierHotel {
  hotelId: string;
  name: string;
  price: number;
}

export interface HotelComparisonResult {
  hotelId: string;
  name: string;
  price: number;
  supplier: SupplierName;
}

export interface SearchHotelsInput {
  city: string;
  checkIn: string;
  checkOut: string;
  scenarioA?: SupplierScenario;
  scenarioB?: SupplierScenario;
}

export interface SupplierActivityInput {
  supplier: SupplierName;
  city: string;
  checkIn: string;
  checkOut: string;
  requestId: string;
  scenario?: SupplierScenario;
}

export interface SupplierOutcome {
  supplier: SupplierName;
  ok: boolean;
  hotels: SupplierHotel[];
  errorMessage?: string;
}

export type WorkflowSearchResult =
  | {
      status: 'found';
      hotel: HotelComparisonResult;
    }
  | {
      status: 'no_hotels';
      message: string;
    };
