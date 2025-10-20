# Backend & ML Services

This repo includes a production-ready Node backend and Python ML microservices.

## Services
- services/backend (Node/Express, Supabase, OCR, CSV, Swagger)
- services/ml-classifier (FastAPI classification)
- services/ml-fraud (FastAPI anomaly detection)
- services/ml-forecast (FastAPI forecasting)

## Run locally
- cp services/backend/.env.example services/backend/.env
- Fill SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, DATABASE_URL
- docker compose up --build

Backend: http://localhost:8787 (docs at /docs)
Frontend: http://localhost:3000
Classifier: :8001, Fraud: :8002, Forecast: :8003

## Notes
- All backend routes require Authorization: Bearer <Supabase JWT>
- Files are uploaded to Supabase Storage (`receipts` bucket).
- CSV import inserts transactions with needs_review=true.
- See services/backend/src/docs/openapi.json for API surface.
