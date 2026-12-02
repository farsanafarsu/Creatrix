# CREATRIX

An influencer database for marketing agencies. Keep every creator in one table, with Instagram metrics that refresh daily, automatic size tiers, rate cards, contacts, tags and campaign pipelines.

| Layer    | Tech |
|----------|------|
| Frontend | Plain HTML, CSS and JavaScript (ES modules, no framework) + three.js for the 3D hero; Vite as dev server/bundler (`/frontend`) |
| Backend  | Python, Django 5.2, Django REST Framework, SimpleJWT (`/backend`) |
| Database | MongoDB 6+ through the official **django-mongodb-backend**. Django's auth tables and every model live in MongoDB. |
| Sync     | `instagram_service.py` (Graph API Business Discovery, plus a mock mode), background thread, daily scheduler, management command |

---

**Going live?** See [DEPLOY.md](DEPLOY.md) (MongoDB Atlas + Render + Vercel, all free tiers).

## Quick start (Windows, PowerShell)

### 1. MongoDB

Pick one:

```powershell
# A) Install MongoDB Community as a Windows service (starts automatically)
winget install MongoDB.Server

# B) Docker
docker run -d --name creatrix-mongo -p 27017:27017 mongo:8
```

macOS: `brew tap mongodb/brew; brew install mongodb-community; brew services start mongodb-community`

Check it's up: `mongosh --eval "db.runCommand({ping:1})"` (or just run the backend; `migrate` fails fast if Mongo isn't reachable).

### 2. Backend (http://localhost:8000)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1            # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                # then set DJANGO_SECRET_KEY / JWT_SIGNING_KEY
python manage.py migrate
python manage.py seed_demo            # demo@creatrix.com / Demo@12345, 60 influencers
python manage.py runserver
```

### 3. Frontend (http://localhost:5173)

```powershell
cd frontend
npm install
copy .env.example .env                # VITE_API_URL=http://localhost:8000/api
npm run dev
```

Open http://localhost:5173 and log in with **demo@creatrix.com / Demo@12345**. The login page has a "Use the demo account" shortcut.

### Optional: daily sync

```powershell
cd backend; .venv\Scripts\Activate.ps1
python manage.py run_scheduler        # stays running; syncs all workspaces daily at SYNC_DAILY_HOUR (UTC)
python manage.py sync_instagram       # one-off sync of every connected workspace
```

### Importing from LynkLead

Export from LynkLead (Influencers → Export), then:

```powershell
cd backend
python manage.py import_lynklead ..\imports\lynklead-export.csv --workspace "Mark" --owner admin@gmail.com
```

All 31 LynkLead columns are kept (`apps/influencers/lynklead.py`). Re-running updates creators in place. Imported creators are marked `source="lynklead"`, and **demo-mode sync never overwrites them**; connect a live Instagram token to refresh their metrics.

### Tests

```powershell
cd backend; python manage.py test apps     # needs MongoDB running (creates test_creatrix)
cd frontend; npm run build; npm run lint
```

---

## Project structure

```
backend/
  config/
    settings.py          all settings, read from .env
    tiers.py             <- tier thresholds + Nano toggle (the one place to change them)
    mongo_apps.py        contrib apps re-declared with ObjectId primary keys
  mongo_migrations/      Mongo-compatible migrations for admin/auth/contenttypes
  apps/
    core/                workspace scoping, ObjectId JSON, pagination, error format
    accounts/            User (email login), Workspace, WorkspaceMember, auth API
    influencers/         Influencer, Tag, tiers.py, filters, CSV import/export, seed_demo
    campaigns/           Campaign, CampaignInfluencer (pipeline status per creator)
    instagram/           InstagramConnection, SyncLog, instagram_service.py, sync.py, commands
frontend/
  index.html             the single page shell (the router renders into #app)
  src/main.js            routes, auth guards, dashboard shell
  src/styles/            tokens.css (every color, font, radius, glow), base, ui, landing, app
  src/lib/               dom helpers (h, icon), fetch API client (JWT refresh + workspace header),
                         auth store, History-API router, formatters, constants
  src/ui/                buttons, fields, badges, avatar, tilt cards; modal, drawer, popover, toasts, pagination
  src/three/             creator-scene.js (three.js hero, lazy-loaded) + scene3d.js (fallback orb, pausing)
  src/components/        influencers (sync bar, drawer, form, CSV import, bulk), campaigns, reports charts
  src/pages/             home, login/register/404, shell, influencers, campaigns, reports, sync-history, settings
```

## Theme

All design tokens live in [frontend/src/styles/tokens.css](frontend/src/styles/tokens.css), including `--bg`, `--card`, `--border`, `--lime`, `--cyan`, `--muted`, the tier colors, fonts and the glow shadows. Glows and tints are derived from `--lime` with `color-mix()`, so changing the lime hex updates buttons, focus rings, tabs, badges and the three.js hero scene together.

## Influencer tiers

Calculated on the backend from `followers` on **every save and every sync** (`Influencer.save()` → `apps/influencers/tiers.py`):

| Tier  | Followers |
|-------|-----------|
| Nano  | under 10K (off by default: `ENABLE_NANO_TIER=true`) |
| Micro | 10K – 100K |
| Macro | 100K – 1M |
| Mega  | 1M+ |

**UGC** is a manual flag (`is_ugc`), not a tier. A creator can be Micro *and* UGC. Thresholds are in [backend/config/tiers.py](backend/config/tiers.py). With Nano off, accounts under 10K show as "Untiered". The Size filter supports every tier, plus `ugc` and `untiered`.

The same save also recalculates:
- `engagement_rate = (avg_likes + avg_comments) / followers * 100`
- `needs_attention` (+ `attention_reason`): failed sync, profile not found, or missing followers/category.

## Instagram sync

- **Mock mode** (default when the connection has no token): realistic, deterministic fake profiles and posts. About 2% of requests fail at random, and handles containing `notfound` always return "not found", so you can demo the needs-attention flow.
- **Live mode**: in the dashboard click *Connect Instagram* and enter your Instagram Business account's IG user id and a long-lived token. The token is verified, stored server-side and never returned by the API. The service calls `GET /{ig-user-id}?fields=business_discovery.username(handle){...}`.
  - Only Business/Creator profiles are visible to Business Discovery. Personal accounts are marked `not_found`.
  - Business Discovery doesn't expose reel play counts for other accounts, so `avg_reel_views` is only filled in mock mode.
  - Rate-limit errors (codes 4/17/32/613) stop the run cleanly and are logged. 5xx errors and network failures retry with backoff. Expired tokens stop the run with a "reconnect" message.
- **Three ways to run it:**
  1. The *Sync latest* button → `POST /api/instagram/sync/` starts a background thread and the UI polls the SyncLog for progress.
  2. A daily schedule → `python manage.py run_scheduler`, **or** cron: `0 3 * * * cd /path/backend && .venv/bin/python manage.py sync_instagram --trigger scheduled`. On Windows, use Task Scheduler running `.venv\Scripts\python.exe manage.py sync_instagram --trigger scheduled`.
  3. `python manage.py sync_instagram [--workspace <slug>]`.
- Every run writes a `SyncLog` (trigger, mode, totals, per-handle errors) and sets `sync_status` / `needs_attention` per influencer. Only one sync runs per workspace at a time (the API returns 409 otherwise).

**Why not Celery + Redis?** Celery no longer officially supports Windows, and it would add Redis as a third service to run. For one daily job and a button, a thread plus a management command (or cron) has no extra moving parts. If you deploy on Linux and want retries and distributed workers, `run_sync(log)` is a plain function and drops into a Celery task unchanged.

## API overview

All endpoints except register/login/refresh need `Authorization: Bearer <access>`. Send `X-Workspace-ID` to choose a workspace; it defaults to your oldest membership. Every query is filtered to the active workspace, and ids from other workspaces return 404 or are ignored.

| Method | Path | |
|---|---|---|
| POST | `/api/auth/register/` | `{email, password, full_name, workspace_name}` → user + tokens |
| POST | `/api/auth/login/` · `/api/auth/refresh/` | rate limited (`AUTH_RATE_LIMIT`, default 10/min) |
| GET | `/api/auth/me/` | user + workspaces |
| POST | `/api/auth/workspaces/` | create another workspace |
| GET/POST | `/api/influencers/` | `?search= category= size= status= tag= sort= page= page_size=` |
| GET/PATCH/DELETE | `/api/influencers/{id}/` | detail includes bio, recent posts, linked campaigns |
| GET | `/api/influencers/stats/` | the 4 dashboard cards |
| GET | `/api/influencers/meta/` | categories, active tiers, tags |
| POST | `/api/influencers/bulk/` | `{action: delete\|add_tag\|remove_tag\|add_to_campaign, ids, tag?, campaign_id?}` |
| GET | `/api/influencers/export/` | CSV, same filters as the list, or `?ids=` |
| POST | `/api/influencers/import/preview/` | multipart `file` → headers, sample rows, suggested mapping |
| POST | `/api/influencers/import/` | multipart `file` + `mapping` JSON + `update_existing` |
| CRUD | `/api/campaigns/` | `?status= search=` |
| GET/POST | `/api/campaigns/{id}/influencers/` | list / attach `{influencer_ids, status}` |
| PATCH/DELETE | `/api/campaigns/{id}/influencers/{entry_id}/` | pipeline status, agreed fee, notes |
| GET/POST/DELETE | `/api/instagram/connection/` | connect (owner/admin), disconnect |
| POST | `/api/instagram/sync/` | start a background sync (202) |
| GET | `/api/instagram/sync-logs/` · `/{id}/` | history / progress |
| GET | `/api/reports/` | everything the Reports page draws (tiers, categories, cities, rates, campaigns, sync health) |
| GET/PATCH | `/api/workspace/` | current workspace; rename (owner/admin) |
| GET/POST | `/api/workspace/members/` | list / add an existing user by email (owner/admin) |
| PATCH/DELETE | `/api/workspace/members/{id}/` | change role / remove; the owner can't be changed |
| PATCH | `/api/auth/me/` · POST `/api/auth/password/` | update your name / change password |
| GET/POST/PATCH/DELETE | `/api/tags/` | tag catalog with usage counts; rename/delete updates every creator |

## Notes on django-mongodb-backend

django-mongodb-backend worked for everything here, so there was no need to fall back to MongoEngine. Points worth knowing:

- `DEFAULT_AUTO_FIELD` is `ObjectIdAutoField`, and the admin/auth/contenttypes apps are re-declared in `config/mongo_apps.py` with their migrations in `mongo_migrations/`. If you upgrade Django, regenerate those with `python manage.py makemigrations admin auth contenttypes`.
- Lists (`categories`, `tags`) use the backend's `ArrayField`. `recent_posts` is a `JSONField`.
- Indexes: workspace (FK), handle, workspace+tier, workspace+followers, workspace+categories, workspace+last_synced_at, unique workspace+platform+handle, and a **MongoDB text index** (handle/name/location/tags/bio) created in `influencers/migrations/0002_text_index.py`. The search box uses case-insensitive substring matching, so partial handles like `@kia` work.
- On a standalone `mongod`, Django's `atomic()` is a no-op because transactions need a replica set. Nothing in the app depends on multi-document transactions.
