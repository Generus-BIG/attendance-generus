# Generus Attendance Dashboard

![React](https://img.shields.io/badge/React_19-%2320232a.svg?&logo=react&logoColor=%2361DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript_5.9-%23007ACC.svg?&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite_7-%23646CFF.svg?&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-%2306B6D4.svg?&logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-%233FCF8E.svg?&logo=supabase&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand_5-%23000.svg?&logo=zustand&logoColor=white)
![Maintenance](https://img.shields.io/badge/Maintenance-Yes-green)
![Build](https://img.shields.io/badge/Build-Passing-green)
[![Deploy](https://img.shields.io/badge/Live-big--attendance.vercel.app-brightgreen)](https://generus-big.vercel.app/)

MuMiBig's dashboard for attendance, participant records, approvals, and LUPG monthly reporting. Built on React and Supabase.

## Features

- **Attendance Tracking** -- Mobile-optimized public forms with real-time logging
- **Participant Management** -- Group-based registry with CRUD, export to Excel
- **Form System** -- Dynamic attendance forms with slug-based public URLs
- **Dashboard Analytics** -- Monthly recap with per-kelompok charts (Recharts)
- **RBAC** -- Role-based access control with Supabase RLS + client-side permission gates
- **Manage Role** -- User CRUD via Supabase Edge Function (Super Admin only)
- **Responsive UI** -- Mobile-first with light/dark mode

## Tech Stack

| Layer         | Technology                                     |
| ------------- | ---------------------------------------------- |
| Framework     | React 19 + Vite 7 (SWC)                        |
| Language      | TypeScript ~5.9                                |
| Routing       | TanStack Router v1 (file-based)                |
| Data Fetching | TanStack Query v5                              |
| Tables        | TanStack Table v8                              |
| State         | Zustand v5                                     |
| Backend       | Supabase (Postgres, Auth, Edge Functions, RLS) |
| Styling       | Tailwind CSS v4 + shadcn/ui (new-york)         |
| Forms         | react-hook-form v7 + Zod v4                    |
| Charts        | Recharts                                       |
| Icons         | Lucide React                                   |

## Getting Started

### Prerequisites

- Node.js 22.13 or later
- pnpm at the version in `package.json#packageManager`

### Setup

```bash
pnpm install --frozen-lockfile
```

Copy `.env.example` to `.env.local` and fill in the Supabase project URL and publishable or legacy anon key.

```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_key
```

```bash
pnpm dev
```

`pnpm assistant:dev` runs the Dashboard Assistant alongside Vite. Set its server-only values from `.env.example` when working on the Assistant.

### Optional attendance radius

Apply [the attendance radius migration](supabase/migrations/20261230085502_attendance_radius.sql) before enabling the frontend. It moves the two existing guarded writers to the private `attendance_gate` schema and keeps the public RPC names with a trailing optional position. Keep that schema outside the Data API. Existing forms have no venue. Run [the SQL regression](supabase/tests/attendance_radius.sql) on a disposable database, regenerate public database types, and verify both RPC signatures and grants before release. Disable any active venue restrictions before rolling back the frontend, as older clients cannot send a fix.

Create and Edit use Leaflet with [OpenStreetMap tiles](https://operations.osmfoundation.org/policies/tiles/) and explicit searches against [Photon](https://github.com/komoot/photon). The demo search endpoint is for very occasional use only. For regular traffic set `VITE_PHOTON_URL` to your own HTTPS Photon search endpoint ending in `/api/` with CORS enabled before building. This URL is public. Do not put secrets in it. The map provider sees admin tile requests and Photon receives the typed query. Neither receives participant fixes. Keep map attribution and the browser Referer enabled.

Use HTTPS or localhost for geolocation. The venue name, center and radius are public. Only Hadir on restricted forms requests a fresh browser position, also during new participant registration. Both the browser and the RPC check the reported distance and reject accuracy worse than the radius or 100 m, whichever is smaller. GPS can drift and clients can spoof coordinates. No participant position is written to attendance tables. Avoid logging RPC bodies in proxies or telemetry.

### Optional Unsplash form banners

The illustrated banner works without Unsplash. For photo search in **Create New Form** and **Edit Form**, apply [the banner migration](supabase/migrations/20261229183633_attendance_form_banner.sql), provide `UNSPLASH_ACCESS_KEY` as a server-side Supabase Edge Function secret, and deploy [form-banners](supabase/functions/form-banners/index.ts). Keep this key out of Vite and browser configuration. The function uses the existing Supabase URL and anon key to verify the signed-in admin.

The picker searches on explicit request and records photo selection using the returned download location. The public form hotlinks the image without a visible photographer credit; selection still records the download through the returned download location, tracking parameters included. See the [Unsplash API guidelines](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines).

For a local preflight, run `deno task preflight` from `supabase/functions/form-banners`. The function has its own [Deno configuration](supabase/functions/form-banners/deno.json) and lockfile. Deno may download pinned packages on the first run. The tests use synthetic roles and mock responses without access to environment variables or the network. Run `pnpm verify` from the repository root for the application checks.

The create route and both banner actions require Admin or Super Admin. The migration validates public photo metadata and leaves existing table permissions and RLS intact. Review direct writes to `attendance_forms.banner` separately for roles with permission to insert or update their own forms, including Team Manager.

## Project Structure

```
api/              # Vercel route handlers for public forms and the Assistant
scripts/          # Shared test setup and bundle checks
src/
  features/       # Feature modules (participants, attendance, forms, approvals, manage-role, dashboard)
  components/     # Shared UI (data-table, layout, shadcn primitives)
  routes/         # TanStack Router file-based routes (auto-generates routeTree.gen.ts)
  lib/            # Supabase client, schema (Zod), RBAC config, utilities
  hooks/          # usePermissions, useDialogState, useTableUrlState
  stores/         # Zustand auth store (role, kelompok from app_metadata)
  context/        # React providers (theme, layout, sidebar, search)
  mastra/         # Dashboard Assistant server code
supabase/
  functions/      # Supabase Edge Functions
  migrations/     # Postgres schema and policy changes
  tests/          # Database regressions
```

## RBAC Roles

| Role         | Scope                                      |
| ------------ | ------------------------------------------ |
| Super Admin  | Full access + user management              |
| Admin        | Full data access, view-only on Manage Role |
| Team Manager | CRUD scoped to own kelompok                |
| MT           | PHQ and Intensif scoped to own kelompok    |
| Member       | Read-only                                  |

Roles stored in Supabase `app_metadata` (server-only, tamper-proof). Enforced at DB level via RLS policies and at UI level via `usePermissions` hook + `PermissionGate` component.

## Scripts

| Command            | Description                                                              |
| ------------------ | ------------------------------------------------------------------------ |
| `pnpm dev`         | Start dev server                                                         |
| `pnpm build`       | App and Edge Function type checks, then Vite production build            |
| `pnpm lint`        | ESLint                                                                   |
| `pnpm test`        | App, Vercel, and Edge Function regressions using local fixtures          |
| `pnpm test:bundle` | Verify production chunk size, lazy features, and browser bundle contents |
| `pnpm verify`      | Run lint, regressions, the production build, and bundle checks           |
| `pnpm format`      | Prettier auto-fix                                                        |
| `pnpm knip`        | Find unused exports/dependencies                                         |

GitHub Actions runs `pnpm verify` on pull requests and pushes to `main`. SQL regressions live in [`supabase/tests/`](supabase/tests/) and browser harnesses live beside their features.

Created by Royanrosyad
