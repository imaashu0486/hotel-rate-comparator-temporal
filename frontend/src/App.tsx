import { FormEvent, useRef, useState } from 'react';
import { SearchForm } from './components/SearchForm';
import { SearchResult } from './components/SearchResult';
import {
  cancelHotelSearch,
  SearchCancelledError,
  searchHotels,
} from './services/hotelApi';
import { HotelResult } from './types';

function getDefaultDates(): { checkIn: string; checkOut: string } {
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const dayAfter = new Date(today);
  dayAfter.setDate(today.getDate() + 3);

  return {
    checkIn: tomorrow.toISOString().slice(0, 10),
    checkOut: dayAfter.toISOString().slice(0, 10),
  };
}

export function App() {
  const defaults = getDefaultDates();
  const [city, setCity] = useState('Delhi');
  const [checkIn, setCheckIn] = useState(defaults.checkIn);
  const [checkOut, setCheckOut] = useState(defaults.checkOut);

  const [isLoading, setIsLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noHotelsMessage, setNoHotelsMessage] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [result, setResult] = useState<HotelResult | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const activeSearchIdRef = useRef<string | null>(null);

  const validateInputs = (): string | null => {
    const trimmedCity = city.trim();
    if (!trimmedCity) {
      return 'Please enter a city name.';
    }
    if (trimmedCity.length < 2) {
      return 'City name must be at least 2 characters.';
    }
    if (!checkIn) {
      return 'Please select a check-in date.';
    }
    if (!checkOut) {
      return 'Please select a check-out date.';
    }
    if (checkOut <= checkIn) {
      return 'Check-out date must be after check-in date.';
    }
    return null;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isLoading) {
      return;
    }

    const validationIssue = validateInputs();
    if (validationIssue) {
      setValidationError(validationIssue);
      return;
    }

    const searchId = crypto.randomUUID();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    activeSearchIdRef.current = searchId;

    setValidationError(null);
    setErrorMessage(null);
    setNoHotelsMessage(null);
    setStatusNote(null);
    setResult(null);
    setIsLoading(true);

    try {
      const response = await searchHotels(
        {
          city: city.trim(),
          checkIn,
          checkOut,
          searchId,
        },
        controller.signal
      );

      if (response.kind === 'no_hotels') {
        setNoHotelsMessage(response.message);
      } else {
        setResult(response.hotel);
      }
    } catch (error) {
      if (error instanceof SearchCancelledError) {
        setStatusNote('Search cancelled.');
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('An unexpected error occurred while searching for hotels.');
      }
    } finally {
      abortControllerRef.current = null;
      activeSearchIdRef.current = null;
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    const searchId = activeSearchIdRef.current;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    if (searchId) {
      void cancelHotelSearch(searchId);
    }
  };

  return (
    <main className="page-container">
      <div className="card">
        <header className="page-header">
          <h1>Hotel Rate Comparator</h1>
          <p className="subtitle">
            Compare live rates across suppliers and find the cheapest available stay.
          </p>
        </header>

        <SearchForm
          city={city}
          checkIn={checkIn}
          checkOut={checkOut}
          isLoading={isLoading}
          validationError={validationError}
          onCityChange={setCity}
          onCheckInChange={setCheckIn}
          onCheckOutChange={setCheckOut}
          onSubmit={handleSubmit}
          onCancel={handleCancel}
        />

        <SearchResult
          isLoading={isLoading}
          result={result}
          noHotelsMessage={noHotelsMessage}
          errorMessage={errorMessage}
          statusNote={statusNote}
        />
      </div>
    </main>
  );
}

export default App;
