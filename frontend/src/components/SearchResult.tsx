import React from 'react';
import { HotelResult } from '../types';

interface SearchResultProps {
  isLoading: boolean;
  result: HotelResult | null;
  noHotelsMessage: string | null;
  errorMessage: string | null;
  statusNote: string | null;
}

export const SearchResult: React.FC<SearchResultProps> = ({
  isLoading,
  result,
  noHotelsMessage,
  errorMessage,
  statusNote,
}) => {
  if (isLoading) {
    return (
      <section className="status-card loading-card" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <div>
          <p className="status-title">Comparing hotel rates...</p>
          <p className="status-subtitle">
            Querying suppliers concurrently via Temporal workflow.
          </p>
        </div>
      </section>
    );
  }

  if (errorMessage) {
    return (
      <section className="status-card error-card" role="alert">
        <p className="status-title">Search Failed</p>
        <p className="status-subtitle">{errorMessage}</p>
      </section>
    );
  }

  if (noHotelsMessage) {
    return (
      <section className="status-card empty-card" aria-live="polite">
        <p className="status-title">{noHotelsMessage}</p>
        <p className="status-subtitle">
          Try a different city or adjust your check-in and check-out dates.
        </p>
      </section>
    );
  }

  if (statusNote) {
    return (
      <section className="status-card info-card" aria-live="polite">
        <p className="status-title">{statusNote}</p>
      </section>
    );
  }

  if (!result) {
    return null;
  }

  return (
    <section className="result-card" aria-live="polite">
      <div className="result-header">
        <span className="result-badge">Cheapest Available Rate</span>
        <span className="result-supplier">{result.supplier}</span>
      </div>
      <h2 className="result-hotel-name">{result.name}</h2>
      <div className="result-meta">
        <div>
          <span className="meta-label">Price</span>
          <span className="meta-value price-value">
            &#8377;{result.price.toLocaleString('en-IN')}
          </span>
        </div>
        <div>
          <span className="meta-label">Supplier</span>
          <span className="meta-value">{result.supplier}</span>
        </div>
        <div>
          <span className="meta-label">Hotel ID</span>
          <span className="meta-value">{result.hotelId}</span>
        </div>
      </div>
    </section>
  );
};
