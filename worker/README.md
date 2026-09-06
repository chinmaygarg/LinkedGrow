# LinkedGrow worker

The worker is the browser plane of LinkedGrow. It opens one persistent Chrome per connected LinkedIn account, signed in with the credentials the user gave the app and going out through that account's own dedicated address, and it does everything the product does on LinkedIn: sourcing people, sending invitations, running conversations, publishing scheduled posts, reading the numbers back. The app never touches LinkedIn; it writes work into the database and the worker picks it up.

`src/worker.ts` runs 5 loops against the same database the app uses: the agents pass every 5 minutes, the publishing pass every minute, the insights pass every 30 minutes, a connect pass every 8 seconds for accounts waiting to be signed in, and a cron pass that ticks every minute and runs each housekeeping job on its own cadence (`src/cron/pass.ts`): agent alerts every 15 minutes, the leads digest every 7 days, and once a day the proxy watchdog, the selector health check, media cleanup, dedicated address renewal and the supplier balance check. Chrome runs headful under Xvfb, and the number of browsers open at once is capped by `WORKER_SLOTS`.

## In Docker Compose

The `worker` service of the stack's `docker-compose.yml` runs `ghcr.io/digihold/linkedgrow-worker`, built from `docker/Dockerfile.worker`, mounts the `profiles` and `uploads` volumes, and starts once the app reports healthy. Nothing to configure beyond `WORKER_SLOTS` in the root `.env`: the database address, the edition and the encryption key are wired by the compose file. On an amd64 host the image installs Google Chrome; on arm64 it installs Chromium and the entrypoint sets `CHROME_PATH` for it.

## On a machine of its own

```
cd worker
npm install
npx patchright install chrome
cp .env.example .env
npm run worker
```

Fill `.env` before the last command:

| Variable | What it is |
|---|---|
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | The same database the app uses. In compose this is `http://db:8080` with no token; locally, `file:../linkedgrow.db`. |
| `ENCRYPTION_KEY` | The same 64 hex characters as the app's key. A credential encrypted with another key is unreadable. |
| `WORKER_ENV` | `production` refuses to run an agent that has no dedicated address allocated. |
| `LINKEDGROW_EDITION` | `self-hosted` (default) reads the AI key and the proxy supplier key from the instance settings row the setup wizard wrote. |
| `PROFILE_ROOT` | Where the per account Chrome profiles live. |
| `WORKER_SLOTS` | Concurrent browsers. 2 fits a 4 GB box; 12 needs 16 GB. |
| `CHROME_PATH` | Optional path to a Chromium or Chrome binary. Unset means the Google Chrome channel, which exists on amd64 only. |
| `STORAGE_ROOT` | Where a profile avatar is written on local disk. Defaults to `/data/uploads`, which only exists inside the Docker volume; running the worker outside Compose needs this pointed at a real directory, and at the same one the app's `STORAGE_ROOT` uses, or the app can never serve back what the worker just wrote. |
| `OPENAI_BASE_URL` | Repoints the `openai` provider slot at any OpenAI-compatible endpoint, a local server included, instead of the real `api.openai.com`. Must match the app's value exactly. |

## Manual profile re-capture

```
npm run recapture-profile -- <linkedinAccountId>
```

`ensureProfileCaptured()` (`src/linkedin/profile.ts`) reads an account's name,
headline, avatar, maturity and connection count off LinkedIn once, then skips
outright forever once `profile_url`, `full_name` and `maturity` are all set.
That makes it cheap on every normal pass, and also means nothing calls it
again on an already captured account, even after a fix to how the avatar is
stored. This script clears nothing and asks nothing new of LinkedIn: it
reopens the account's already signed in Chrome profile from `PROFILE_ROOT`
and calls `ensureProfileCaptured()` directly. Useful for confirming a storage
fix, or refreshing a name or picture LinkedIn has since changed, without
risking the sign in checkpoint a fresh login can trigger. Clear the 3 columns
above from `linkedin_accounts` first if you want a genuine re-read rather
than the immediate skip.

## Checks

```
npm run typecheck
npm test
```

Both must pass before a pull request. The tests under `src/` and `../shared/` run with Node's own test runner, no browser needed.
