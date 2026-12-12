import React, { FormEvent } from 'react';

interface SearchFormProps {
  city: string;
  checkIn: string;
  checkOut: string;
  isLoading: boolean;
  validationError: string | null;
  onCityChange: (value: string) => void;
  onCheckInChange: (value: string) => void;
  onCheckOutChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}

export const SearchForm: React.FC<SearchFormProps> = ({
  city,
  checkIn,
  checkOut,
  isLoading,
  validationError,
  onCityChange,
  onCheckInChange,
  onCheckOutChange,
  onSubmit,
  onCancel,
}) => {
  return (
    <form className="search-form" onSubmit={onSubmit} noValidate>
      <div className="form-group">
        <label htmlFor="city">City</label>
        <input
          id="city"
          name="city"
          type="text"
          placeholder="e.g., Delhi, Mumbai, Bengaluru"
          value={city}
          onChange={(e) => onCityChange(e.target.value)}
          disabled={isLoading}
          required
        />
      </div>

      <div className="date-row">
        <div className="form-group">
          <label htmlFor="checkIn">Check-in Date</label>
          <input
            id="checkIn"
            name="checkIn"
            type="date"
            value={checkIn}
            onChange={(e) => onCheckInChange(e.target.value)}
            disabled={isLoading}
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="checkOut">Check-out Date</label>
          <input
            id="checkOut"
            name="checkOut"
            type="date"
            value={checkOut}
            onChange={(e) => onCheckOutChange(e.target.value)}
            disabled={isLoading}
            required
          />
        </div>
      </div>

      {validationError && (
        <p className="inline-error" role="alert">
          {validationError}
        </p>
      )}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={isLoading}>
          {isLoading ? 'Searching...' : 'Search Hotels'}
        </button>

        {isLoading && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
          >
            Cancel Search
          </button>
        )}
      </div>
    </form>
  );
};
