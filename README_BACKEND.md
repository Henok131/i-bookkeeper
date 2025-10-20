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

## Email (SendGrid)
- Backend reads `SENDGRID_API_KEY` and `SENDGRID_FROM_EMAIL` from env; emails are sent when configured
- OCR failures trigger an alert email automatically when providers fail
- Test endpoint: `POST /admin/test-email` with JSON `{ to, subject, text }` and a valid JWT

## OCR fallback alerts
- OCR worker tries Google Document AI → AWS Textract → Local Tesseract
- If all fail, backend logs and sends an email notification (when SendGrid configured)

## Testing `/admin/test-email`
- Use curl (replace TOKEN with Supabase JWT):
```
curl -X POST $BACKEND_URL/admin/test-email \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"to":"info@asenaytech.com","subject":"Test Alert from i-Bookkeeper","text":"Hello from i-Bookkeeper."}'
```
