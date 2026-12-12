import { HotelResult, SearchHotelsPayload, SearchResponse } from '../types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export class SearchCancelledError extends Error {
  constructor(message = 'Search was cancelled.') {
    super(message);
    this.name = 'SearchCancelledError';
  }
}

export async function searchHotels(
  payload: SearchHotelsPayload,
  signal: AbortSignal
): Promise<SearchResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/search-hotels`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new SearchCancelledError();
    }
    throw new Error('Unable to reach the hotel search service. Please ensure the backend is running.');
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response body
  }

  if (response.status === 404 && data.code === 'NO_HOTELS_FOUND') {
    return {
      kind: 'no_hotels',
      message: typeof data.error === 'string' ? data.error : 'No hotels found',
    };
  }

  if (response.status === 499) {
    throw new SearchCancelledError(
      typeof data.error === 'string' ? data.error : 'Search was cancelled.'
    );
  }

  if (!response.ok) {
    const message =
      typeof data.error === 'string' && data.error.trim().length > 0
        ? data.error
        : `Search failed with status ${response.status}.`;
    throw new Error(message);
  }

  return {
    kind: 'found',
    hotel: data as unknown as HotelResult,
  };
}

export async function cancelHotelSearch(searchId: string): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/api/search-hotels/${encodeURIComponent(searchId)}/cancel`, {
      method: 'POST',
    });
  } catch {
    // Best-effort explicit cancellation; AbortController also triggers server-side disconnect handling
  }
}
