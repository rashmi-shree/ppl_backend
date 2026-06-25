# ppl_backend

Express.js REST API for the PPL Workout Tracker. Provides JWT authentication and full CRUD for workout sessions and body weight data. Used by both `ppl_web_app` (Next.js) and `ppl_mobile_app` (React Native).

## Stack

- **Runtime:** Node.js + TypeScript
- **Framework:** Express.js
- **Database:** PostgreSQL via Prisma ORM
- **Auth:** JWT (access token 15min) + refresh token rotation (7 days)
- **Security:** helmet, cors, express-rate-limit, bcryptjs

## Prerequisites

- Node.js >= 18
- PostgreSQL running locally (or a connection string to a remote instance)

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Copy and fill in environment variables
cp .env.example .env
# Edit .env — set DATABASE_URL and generate JWT secrets

# 3. Generate JWT secrets
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# 4. Run database migrations (creates all tables)
npm run db:migrate

# 5. Start in development mode (hot reload)
npm run dev
```

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start with hot reload (ts-node-dev) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled `dist/index.js` |
| `npm run db:migrate` | Run Prisma migrations |
| `npm run db:generate` | Regenerate Prisma client |
| `npm run db:studio` | Open Prisma Studio (DB GUI) |

## API Reference

### Auth — `/auth`

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | — | Create account, returns tokens |
| POST | `/auth/login` | — | Sign in, returns tokens |
| POST | `/auth/refresh` | — | Rotate refresh token, returns new access token |
| POST | `/auth/logout` | Bearer | Invalidate refresh token |
| GET | `/auth/me` | Bearer | Get current user |

### Workout Sessions — `/sessions`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/sessions` | Bearer | List all sessions (`?dayId=push&limit=50&offset=0`) |
| GET | `/sessions/:id` | Bearer | Get one session |
| POST | `/sessions` | Bearer | Create/upsert session (unique per user+day+date) |
| PUT | `/sessions/:id` | Bearer | Update session |
| DELETE | `/sessions/:id` | Bearer | Delete session |

### Body Weight — `/bodyweight`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/bodyweight` | Bearer | List entries (`?limit=90&offset=0`) |
| POST | `/bodyweight` | Bearer | Create/upsert entry (unique per user+date) |
| DELETE | `/bodyweight/:logDate` | Bearer | Delete entry by date (`YYYY-MM-DD`) |

### Workout Parser — `/parse-workout`

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/parse-workout` | Bearer | Parse a natural-language workout message |

```json
// Request body
{ "message": "bench 80kg 5 5 5" }

// Response
{
  "source": "regex",
  "result": {
    "exercise": { "id": "bench_press", "name": "Bench Press" },
    "sets": [{ "setNo": 1, "weight": 80, "reps": 5 }, ...],
    "unit": "kg",
    "candidates": []
  }
}
```

## Environment Variables

See `.env.example` for all required and optional variables.

## Database Schema

```
users              — id, email, passwordHash, createdAt, updatedAt
refresh_tokens     — id, token, userId, expiresAt, createdAt
workout_sessions   — id, userId, dayId, logDate, performedAt, entries (JSON), notes, rpe
body_weights       — id, userId, logDate, weight, unit
```

## Connecting Front-Ends

Both `ppl_web_app` and `ppl_mobile_app` should set their API URL env var to point here:

```
# ppl_web_app (.env.local)
NEXT_PUBLIC_API_URL=http://localhost:3001

# ppl_mobile_app (.env)
API_URL=http://localhost:3001
```

In production, replace with your deployed backend URL (e.g. `https://api.pplapp.com`).
