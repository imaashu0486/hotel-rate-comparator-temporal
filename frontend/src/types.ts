export interface SearchHotelsPayload {
  city: string;
  checkIn: string;
  checkOut: string;
  searchId?: string;
}

export interface HotelResult {
  hotelId: string;
  name: string;
  price: number;
  supplier: string;
}

export type SearchResponse =
  | { kind: 'found'; hotel: HotelResult }
  | { kind: 'no_hotels'; message: string };
