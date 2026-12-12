# Hotel Rate Comparator using Temporal Workflows

## Student Information

- **Name:** Ashish
- **Roll Number:** 231210026
- **Institution:** National Institute of Technology Delhi

## Overview

This project is a full-stack TypeScript application that compares hotel rates across two mock suppliers using **Temporal** workflows. When a user submits a hotel search, the Express backend starts a Temporal workflow that queries Supplier A and Supplier B concurrently, handles retries, enforces an independent 5-second deadline per supplier, supports mid-flight user cancellation, and returns the cheapest available hotel.

## Features

- Concurrent hotel rate fetching from two mock suppliers via Temporal activities
- Independent 5-second timeout per supplier with activity cancellation and HTTP request abortion
- Bounded retry policy (up to 3 attempts) for transient supplier failures
- Deterministic price comparison and tie-breaking (Supplier A preferred on equal prices)
- End-to-end search cancellation from the React UI to the Express backend and Temporal workflow
- Clear handling of empty responses, supplier failures, and validation errors
- Automated unit, Temporal workflow, and HTTP integration tests

## Technology Stack

- **Frontend:** React, TypeScript, Vite, Plain CSS
- **Backend:** Node.js, Express.js, TypeScript
- **Workflow Orchestration:** Temporal TypeScript SDK (`@temporalio/client`, `@temporalio/worker`, `@temporalio/workflow`, `@temporalio/activity`)
- **Testing:** Vitest, `@temporalio/testing`

## Architecture

```text
React Frontend
      |
  Express API
      |
Temporal Workflow
   /       \
Activity A  Activity B
   |           |
Supplier A  Supplier B
   \           /
   Cheapest Result
```

1. The **React Frontend** validates inputs, submits `POST /api/search-hotels`, and supports cancelling an in-flight search using `AbortController` and an explicit cancellation endpoint.
2. The **Express API** validates the request, starts a unique `compareHotelRatesWorkflow` execution on Temporal, listens for client disconnection/cancellation, and returns the result.
3. The **Temporal Workflow** executes `fetchSupplierHotels` activities for Supplier A and Supplier B in parallel, each wrapped in a 5-second `CancellationScope.withTimeout` and a 3-attempt retry policy.
4. **Activities** perform HTTP `GET` requests against `/supplierA/hotels` and `/supplierB/hotels`, sending periodic heartbeats and forwarding Temporal's `cancellationSignal` to `fetch` so slow or cancelled requests are aborted.

## Project Structure

```text
.
├── backend/
│   ├── src/
│   │   ├── routes/
│   │   │   └── searchRoutes.ts
│   │   ├── suppliers/
│   │   │   ├── mockData.ts
│   │   │   └── supplierRoutes.ts
│   │   ├── temporal/
│   │   │   ├── activities.ts
│   │   │   ├── client.ts
│   │   │   ├── worker.ts
│   │   │   └── workflows.ts
│   │   ├── utils/
│   │   │   ├── priceComparison.ts
│   │   │   └── validation.ts
│   │   ├── server.ts
│   │   └── types.ts
│   ├── tests/
│   │   ├── integration.test.ts
│   │   ├── unit.test.ts
│   │   └── workflow.test.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── vitest.config.ts
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── SearchForm.tsx
│   │   │   └── SearchResult.tsx
│   │   ├── services/
│   │   │   └── hotelApi.ts
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   ├── styles.css
│   │   ├── types.ts
│   │   └── vite-env.d.ts
│   ├── index.html
│   ├── package.json
│   └── tsconfig.json
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Prerequisites

- **Node.js** v20+ (tested on v22.11.0) and **npm** v10+
- **Temporal CLI** for running a local Temporal development server

## Installation

1. Clone the repository and navigate to the project root.
2. Install dependencies reproducibly for both backend and frontend:

```bash
npm run install:all
```

(Or run `npm ci --prefix backend && npm ci --prefix frontend` directly.)

3. (Optional) Copy `.env.example` to `.env` if you need custom ports or Temporal addresses:

```bash
cp .env.example .env
```

## Running the Application Locally

### 1. Start the Local Temporal Server

Install the Temporal CLI (if not already installed):
- **Windows (winget):** `winget install Temporal.TemporalCLI`
- **macOS (Homebrew):** `brew install temporal`
- **Linux / WSL2:** `curl -sSf https://temporal.download/cli.sh | sh`

Start the local development server:

```bash
temporal server start-dev
```

### 2. Start the Backend API Server

```bash
npm run dev:backend
```

The backend runs on `http://localhost:3001`.

### 3. Start the Temporal Worker

In a separate terminal:

```bash
npm run dev:worker
```

### 4. Start the Frontend Development Server

In a third terminal:

```bash
npm run dev:frontend
```

Open `http://localhost:5173` in your browser.

## API Endpoints

### `POST /api/search-hotels`

Request body:

```json
{
  "city": "Delhi",
  "checkIn": "2027-01-10",
  "checkOut": "2027-01-12"
}
```

Successful response (`200 OK`):

```json
{
  "hotelId": "B-101",
  "name": "Connaught Place Residency (Supplier B)",
  "price": 2950,
  "supplier": "Supplier B"
}
```

Other status codes:
- `400 Bad Request`: Invalid city or date range (`INVALID_INPUT`)
- `404 Not Found`: No hotels found across available suppliers (`NO_HOTELS_FOUND`)
- `499`: Search cancelled by the user (`SEARCH_CANCELLED`)
- `502 Bad Gateway`: Both suppliers failed (`SUPPLIERS_FAILED`)

### `POST /api/search-hotels/:searchId/cancel`

Requests cancellation of an active workflow associated with `searchId`.

### Mock Supplier Endpoints

- `GET /supplierA/hotels?city=Delhi&checkIn=2027-01-10&checkOut=2027-01-12`
- `GET /supplierB/hotels?city=Delhi&checkIn=2027-01-10&checkOut=2027-01-12`

> **Note:** Both supplier endpoints serve deterministic mock hotel data for assessment purposes.

## Timeout, Retry, and Cancellation Behavior

- **5-Second Supplier Deadline:** Each supplier activity runs inside an independent `CancellationScope.withTimeout(5000, ...)`. If a supplier takes longer than 5 seconds, its scope cancels the activity, Temporal delivers cancellation via heartbeats (`heartbeatTimeout: 2s`, interval `500ms`), and `fetch` aborts the HTTP request via `ctx.cancellationSignal`. The workflow continues with the other supplier's result.
- **Retry Policy:** Activities are configured with `maximumAttempts: 3`, `initialInterval: 200ms`, `backoffCoefficient: 2`, and `maximumInterval: 1s`. Validation errors (`VALIDATION_ERROR`) are marked non-retryable.
- **User Cancellation:** Clicking **Cancel Search** in the frontend aborts the `fetch` request via `AbortController` and calls `/api/search-hotels/:searchId/cancel`. The backend calls `handle.cancel()` on the Temporal workflow, which propagates cancellation to both running activities and terminates the workflow in `CANCELLED` state.

## Reproducing Mock Supplier Scenarios

You can trigger deterministic supplier scenarios by passing optional `scenarioA` / `scenarioB` fields to `POST /api/search-hotels`, setting `SUPPLIER_A_SCENARIO` / `SUPPLIER_B_SCENARIO` environment variables, or passing `?scenario=...` directly to `/supplierA/hotels` or `/supplierB/hotels`.

Supported scenario values: `normal`, `cheaper`, `expensive`, `same-price`, `delay`, `timeout`, `empty`, `error`, `fail-twice`.

Example (Supplier A fails twice before succeeding, Supplier B is expensive):

```bash
curl -X POST http://localhost:3001/api/search-hotels \
  -H "Content-Type: application/json" \
  -d '{"city":"Delhi","checkIn":"2027-01-10","checkOut":"2027-01-12","scenarioA":"fail-twice","scenarioB":"expensive"}'
```

## Running Tests, Type-Checking, and Builds

```bash
# Run unit, Temporal workflow, and HTTP integration tests
npm test

# Type-check backend and frontend
npm run typecheck

# Build backend and frontend
npm run build
```

## Coverage of Mandatory Scenarios

| # | Scenario | Verified In |
|---|---|---|
| 1 | Supplier A is cheaper | `unit.test.ts`, `workflow.test.ts` |
| 2 | Supplier B is cheaper | `unit.test.ts`, `workflow.test.ts`, `integration.test.ts` |
| 3 | Both return the same price (deterministic Supplier A) | `unit.test.ts`, `workflow.test.ts` |
| 4 | Supplier A fails and Supplier B succeeds | `workflow.test.ts` |
| 5 | Both suppliers fail | `workflow.test.ts` |
| 6 | One supplier returns an empty list | `unit.test.ts`, `workflow.test.ts` |
| 7 | Both suppliers return empty lists (`No hotels found`) | `unit.test.ts`, `workflow.test.ts` |
| 8 | One supplier takes >5s (slow activity cancelled) | `workflow.test.ts`, `integration.test.ts` |
| 9 | Supplier A fails twice before succeeding | `workflow.test.ts`, `integration.test.ts` |
| 10 | User cancels request midway (workflow stops gracefully) | `workflow.test.ts`, `integration.test.ts` |

## Known Limitations and Assumptions

- **Mock Data & Pricing:** All hotel listings and prices are simulated, expressed in INR (₹), and do not vary by check-in or check-out dates.
- **Mixed Failure + Empty Response:** If one supplier fails (or times out) and the other succeeds with an empty list `[]`, the workflow returns `"No hotels found"` rather than failing the entire search, since at least one supplier responded successfully with no availability.
- **Pre-compiled Workflow Bundle on Windows:** The backend `worker` and `test` scripts compile TypeScript (`tsc`) first so Temporal's workflow bundler loads `dist/temporal/workflows.js` directly without requiring `@swc/core` native cache writes on Windows environments with strict directory ACLs.

## References

- [Temporal TypeScript SDK Documentation](https://docs.temporal.io/develop/typescript)
- [Temporal Testing Suite Documentation](https://docs.temporal.io/develop/typescript/testing-suite)
