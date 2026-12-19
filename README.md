Run tests:

```
npm run test
```

Format:

```
npm run format
```

Lint:

```
npm run lint
```

To fix:

```
npm run lint:fix
```

Run in dev mode:

```
npm run dev
```

## Bacon API

The Bacon API is implemented as Vercel Functions in `api/`. The public routes are
served from `/api`. The initial port includes:

- `GET /api/daily-actor`
- `GET /api/movies/:actorId`
- `GET /api/actors/:movieId`
- `GET /api/actor/:actorId`
- `GET /api/prime-daily-actor` (Vercel Schedule; requires `CRON_SECRET`)
- `GET /api/player` and `POST /api/player`
- `POST /api/player/recover`
- `POST /api/player/history`

Use the repository root (`.`) as the Vercel project root directory.

Configure these Vercel environment variables:

- `TMDB_API_KEY` (used by all API functions)
- `DATABASE_URL` (the pooled connection string for the dedicated Neon project)
- `CRON_SECRET` (required to authorize the scheduled daily-actor write)

Before deploying, run
[`db/migrations/001_daily_actors.sql`](./db/migrations/001_daily_actors.sql)
in the Neon SQL Editor to create the daily-actor table. Then run
[`db/migrations/002_player_history.sql`](./db/migrations/002_player_history.sql)
to enable player profiles and stat recovery.

On first visit, players create a profile with a display name. The app stores
their name and player ID in a browser cookie, and gives them a recovery code
once. They must save that code separately to restore stats after losing their
browser cookies; a name alone is not used to retrieve an account. The server
stores only a hash of the recovery code and an `HttpOnly` session cookie.

Per-day completion, actor ID, degrees, total solved, and streak stats are kept
in Neon going forward. Actor/movie stacks are not stored in the database. When
a profile is first created, the current browser's saved stats are copied over;
older entries already pruned from that browser cookie cannot be recovered.

To migrate the existing history, export the `DailyActor` tab as CSV and import
its columns into `daily_actors` in this order:

- `Index` → `game_number`
- `Date` → `play_date`
- `Actor ID` → `actor_id`
- `Bacon Number` → `bacon_number`
- `Actor Name` → `actor_name`
- `Timestamp` → `created_at`
- `Result` → `result` (JSON)

Connect to Neon with `psql "$DATABASE_URL"` and run `\copy` from the directory
containing the CSV, replacing the file path with its absolute path. The
provided export has no header row:

```sql
\copy daily_actors (game_number, play_date, actor_id, bacon_number, actor_name, created_at, result) FROM '/path/to/DailyActor.csv' WITH (FORMAT csv, HEADER false);
```

After importing, synchronize the generated game-number sequence so new rows
continue after the imported history:

```sql
SELECT setval(
  pg_get_serial_sequence('daily_actors', 'game_number'),
  COALESCE(MAX(game_number), 1),
  COUNT(*) > 0
)
FROM daily_actors;
```

Keep the spreadsheet as a backup until the deployed API and scheduled job have
been verified against Neon. Then remove the old Sheets service-account and
spreadsheet environment variables from Vercel.

For local development, `npm run dev` proxies `/api` to `http://localhost:3000`.
Run `vercel dev` from the repository root to serve the Vercel Functions there,
and set `DATABASE_URL`, `TMDB_API_KEY`, and `CRON_SECRET` in the local
environment.

The Vercel Schedule invokes `/api/prime-daily-actor` daily at 14:05 UTC
(00:05 in Brisbane), within Vercel's schedule timing window. It chooses an
actor for the next Brisbane calendar date. Vercel sends
`Authorization: Bearer <CRON_SECRET>` to scheduled invocations; keep that
secret configured in the Production environment. To invoke it manually, set
`CRON_SECRET` to the same value configured in Vercel, then run:

```sh
./scripts/prime-daily-actor.sh
```

The script defaults to `https://bacon-topaz.vercel.app/api/prime-daily-actor`.
Override it by setting `PRIME_DAILY_ACTOR_URL` (for example, to test against
`vercel dev`). The script requires HTTPS for remote hosts and does not print
the bearer token.

The mobile app's API base URL has not yet been migrated. The legacy per-process
rate limiter has not been replaced; configure a shared rate limit before
exposing these routes to production traffic.
