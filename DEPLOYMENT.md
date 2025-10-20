# Production Deployment Guide (VPS / Hostinger)

## Prerequisites
- Ubuntu 22.04+ VPS
- Docker + Docker Compose
- Supabase project with required tables + storage buckets (apply migrations)
- Domain names and TLS (NGINX/Traefik recommended)

## Environment
Create `.env` at repo root with:
```
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_EXTRACT_URL=http://backend:8787/uploads/upload-document
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_ANON_KEY=
SENDGRID_API_KEY=
SENDGRID_FROM_EMAIL=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
GOOGLE_DOC_AI_KEY=
AWS_TEXTRACT_KEY=
```

## Build & Run
```
docker compose pull
docker compose up --build -d
```
- Frontend at `:3000`
- Backend at `:8787` (Swagger `/docs`)
- ML services at `:8001/:8002/:8003`

## Reverse Proxy (NGINX Example)
Proxy `frontend` and `backend` via subdomains, enable TLS with Certbot or native Hostinger SSL.

## Migrations
Apply Supabase SQL files in `supabase/migrations/` via Supabase SQL editor or CLI.

## Monitoring & Logs
- Backend logs rotate daily in `services/backend/logs`
- Add UptimeRobot/health checks to `/healthz`

## Backups
- Supabase backups configured in project settings.

## Notes
- All API calls require Supabase JWT (users must be signed in)
- File uploads limited to 5MB and whitelisted types
- OCR jobs queued; ensure Redis is running
