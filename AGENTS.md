# AGENTS.md

This file provides guidance to AI agents (Claude Code, OpenCode, etc.) when working with code in this repository.

## Important Rules

- **DO NOT commit any changes to git.** No `git add`, `git commit`, or `git push`. The user will handle all git operations manually, except user ask and was allowed to do that.
- **Keep AGENTS.md in sync.** Update this file whenever there's a major change: refactoring, new features that change architecture, new DB triggers/RPCs, or changes to conventions/workflow instructions. Minor bug fixes or typo corrections do NOT require an update.
- RBAC is live — roles are `super_admin`, `admin`, `team_manager`, `mt`, `member` (see [src/lib/rbac.ts](src/lib/rbac.ts)). Route access is declared in `ROUTE_ACCESS`, enforced by longest `String.startsWith` prefix in [src/routes/admin/route.tsx](src/routes/admin/route.tsx). MT is default-denied unless that matching entry explicitly includes it (except `/admin`, `/admin/`, and `/admin/403`); other roles preserve legacy allow-by-default behavior. Claims come from `auth.jwt() -> 'app_metadata'`. Keep explicit PHQ child rules and sidebar visibility gating in sync — hiding a nav item alone is not protection.
- **DATE columns in Supabase**: serialize with `format(d, 'yyyy-MM-dd')` from `date-fns`, deserialize with `parse(s, 'yyyy-MM-dd', new Date())`. Never use `new Date(s)` or `.toISOString().slice(0,10)` — both shift the day for non-UTC users. See `toDateOnly` / `fromDateOnly` in [participants-context.tsx](src/features/participants/context/participants-context.tsx).

## Skills & MCP Tools

**Before starting non-trivial work, check if a relevant skill applies** — even a 1% chance means invoke it. Process skills (brainstorming, systematic-debugging) come first; implementation skills come second.

Key skills for this repo:
- **`supabase-postgres-best-practices`** — before writing SQL queries, designing schemas, adding indexes/triggers, or debugging RLS. Reference rule files in `.agents/skills/supabase-postgres-best-practices/references/`.
- **`react-vite-best-practices`** — before configuring Vite, optimizing bundle size, code splitting, or React performance work.
- **`shadcn`** — when adding/modifying shadcn/ui components or working with `components.json`.
- **`systematic-debugging`** — before proposing fixes for any bug or unexpected behavior.
- **`brainstorming`** — before any creative work (new features, components, behavior changes).

**MCP tools** (when available in the session):
- **Supabase MCP**: `apply_migration`, `execute_sql`, `list_tables`, `generate_typescript_types`, `get_advisors`, `get_logs` — use for schema changes and debugging RLS issues. Run `get_advisors` after every migration.
- **Context7 MCP**: library docs lookup (Zustand v5, TanStack Router v1, date-fns v4, Supabase JS v2, etc.). Use this instead of relying on training data for library APIs.
- **Exa MCP**: web search for current best practices and up-to-date information. Use for research when docs/training data may be stale.

Regenerate TypeScript types into `src/lib/database.types.ts` after every schema change (`mcp__supabase__generate_typescript_types`). Do NOT retype the global `supabase` client with `<Database>` — it cascades type errors in existing attendance queries that use `any`-casts.

## Project Overview

Admin dashboard for the MuMiBig organization, built on the `shadcn-admin` template. Two workspaces coexist in one app:

- **Absensi MuMiBig** — operational (participants, attendance, forms, approvals)
- **LUPG** — monthly reporting & monitoring (laporan bulanan kelompok, sensus, program tracker, sarpras, shodaqoh, resume mustin, rekap desa, presentation mode)

Workspace switching is via `TeamSwitcher` in the sidebar; state lives in `useWorkspaceStore` (cookie-persisted) and syncs with URL prefix (`/admin/absensi/*` vs `/admin/lupg/*`).

Reference PPT slides & workflow docs in `reference-ppt/` describe the original manual reporting format that LUPG replaces.

Design specs + implementation plans live in `docs/superpowers/specs/` and `docs/superpowers/plans/`.

## Commands

```bash
pnpm install          # Install dependencies
pnpm dev              # Start Vite dev server (regenerates routeTree.gen.ts)
pnpm assistant:dev    # Start Mastra assistant server (:4111, proxied as /api/assistant/*)
pnpm build            # TypeScript check + Vite production build (tsc -b && vite build)
pnpm lint             # ESLint
pnpm format:check     # Prettier check
pnpm format           # Prettier auto-fix
pnpm knip             # Find unused exports/dependencies
pnpm typecheck:functions # Type-check Supabase Edge Functions
```

Package manager is **pnpm** (not npm/yarn), pinned by `package.json#packageManager` for consistent Vercel installs. No test framework is installed — verify changes via `pnpm build` (tsc) + `pnpm lint` + manual browser check. Standalone checks use Node assert + `.test.mjs` files run directly: `node --test <file>` (assistant: `src/mastra/*.test.mjs`, `src/mastra/tools/*.test.mjs`, `src/features/assistant/*.test.mjs`).

For chunking changes, run `node --test scripts/bundle-size.test.mjs`: it checks the production bundle's 500 kB budget and keeps Assistant/ExcelJS outside the initial static import graph. ExcelJS's prebuilt browser module is the sole size exception (1,000 kB), matching Vite's warning threshold, and remains dynamically loaded. Keep shared runtime helpers out of feature chunks to avoid eager loading through vendor dependencies.

If `pnpm build` fails with "missing route" errors, run `pnpm exec vite build` first to regenerate `src/routeTree.gen.ts`, then `pnpm build` again.

## Environment Variables

Requires `.env.local` with:
```
VITE_SUPABASE_URL=<supabase_url>
VITE_SUPABASE_ANON_KEY=<supabase_anon_key>
ASSISTANT_DATABASE_URL=postgresql://assistant_runtime:<provisioned-password>@<pooler-host>:5432/postgres
```

`ASSISTANT_DATABASE_URL` is server-only and restricted to the `assistant` schema. Provision the `assistant_runtime` password outside migrations; never expose this URL to Vite/client code.

Assistant server additionally requires (server-only, never `VITE_`-prefixed):
```
SUPABASE_URL=<supabase_url>
SUPABASE_ANON_KEY=<supabase_anon_key>
AZURE_OPENAI_ENDPOINT=<azure_endpoint>
AZURE_OPENAI_API_KEY=<azure_key>
AZURE_OPENAI_API_VERSION=<api_version>
```

## Architecture

### Stack
React 19 + Vite 7 (SWC) + TypeScript ~5.9 + Tailwind CSS v4 (Vite plugin, no `tailwind.config`) + shadcn/ui (new-york style) + TanStack Router v1 + TanStack Query v5 + Zustand v5 + Supabase JS v2 + react-hook-form + zod + date-fns v4.

### Routing (TanStack Router — file-based)

- `/` is the English public landing page (`src/features/landing/`), with three accessible Radix preview tabs (Attendance, LUPG overview, Presentation Mode), a seamless sliding selection highlight, and noninteractive authentic captures at `public/images/landing/`. Captures show dated aggregate dashboard and presentation views, excluding participant records and account identities; the presentation preview uses the supplied light Modern cover with its player toolbar and thumbnails in both landing themes; keep screenshot enlargement and fullscreen actions out of this page. Generated community-meeting artwork supports the final CTA; preserve authentic application imagery in every preview (see [asset provenance](docs/superpowers/specs/2026-10-14-public-landing-design.md)). The header action reads `Sign In`; dashboard CTAs target `/admin` with `preload={false}` so the existing auth guard and role-aware workspace default remain authoritative. The sign-in wordmark links to `/`. Landing theme tokens and native CSS scroll-timeline enhancements are scoped in `src/styles/index.css`; sticky previews and heading scrubbing are desktop-only, with static mobile/reduced-motion/unsupported-browser fallbacks; do not fetch private dashboard data or invoke mutations from the public page. Detail sections use Recharts demo charts in `chart-story.tsx`, with explicitly illustrative values that scrub with native scroll; desktop uses sticky left-side explanations that fade and shift between steps while right-side charts scroll independently without overlap (fine pointer, at least 1024×800, no reduced motion). Mobile, short screens, and reduced motion render all final demo values statically. `chart-progress.ts` owns bounded interpolation from zero; test with `node --import tsx --test src/features/landing/components/chart-progress.test.mjs`. Hero captures remain authentic and separate from demo data.
- `src/routes/` — route files; auto-generates `src/routeTree.gen.ts` (never edit manually)
- Route files are thin: define `validateSearch` (zod), set `component` to a feature page
- `(auth)/` — public auth pages
- `admin/route.tsx` — auth guard + workspace-default redirect (reads `useWorkspaceStore` + `WORKSPACE_DEFAULT_PATH`) + `ROUTE_ACCESS` enforcement
- `admin/absensi/*` — attendance workspace routes
- `admin/lupg/*` — reporting workspace routes; admin-only by default (`dashboard`, `recap`, `recap/present`, `mustin`, `config`, `assistant`). Team managers see `reports`, `programs`, `presentation`, `sensus`. `super_admin`, `admin`, and `mt` can use PHQ (`phq/summary`, `phq/participants`, `phq/progress`, `phq/attendance`) plus APR/AR Intensif; the PHQ children have explicit access entries.
- Assistant lives at `/admin/absensi/assistant` + `/admin/lupg/assistant` (one shared `AssistantPage`, `super_admin`/`admin` only) — see Dashboard Assistant section.
- `/absensi/$formId` and `/register/add-participant` — public routes (no auth)
- Router context passes `queryClient` via `createRootRouteWithContext`

### Workspace Architecture (LUPG vs Absensi)

Two parallel sidebars dispatched by active workspace:

- `src/components/layout/data/sidebar-data.ts` — dispatcher (exports `WORKSPACE_TEAMS`, `WORKSPACE_DEFAULT_PATH`, `getSidebarData(role, kelompok, user, workspace)`)
- `sidebar-data-absensi.ts` / `sidebar-data-lupg.ts` — per-workspace nav groups
- `src/stores/workspace-store.ts` — Zustand store holding `activeWorkspace: 'absensi' | 'lupg'`, persisted to `active_workspace` cookie
- `src/hooks/use-active-workspace.ts` — syncs store with URL (reads pathname, updates store if mismatch)
- `TeamSwitcher` in sidebar header triggers `setActiveWorkspace` + `navigate` to workspace default
- `getWorkspaceDefaultPath(workspace, role)` — resolves workspace navigation defaults; MT always lands on `/admin/lupg/phq/summary`, while other roles use `WORKSPACE_DEFAULT_PATH`.

### Dashboard Assistant (Mastra + Azure OpenAI)

- One shared `AssistantPage` (`src/features/assistant/`) exposed at `/admin/absensi/assistant` and `/admin/lupg/assistant`; `super_admin`/`admin` only (explicit `ROUTE_ACCESS` entries + sidebar gating).
- Server code lives in `src/mastra/` but runs as a separate Node service (`pnpm assistant:dev`, port 4111; Vite proxies `/api/assistant/*`). Production uses same-origin Vercel functions in `api/assistant/` importing the same HTTP module + adapters. Browser modules must never import server Mastra code (only the `AssistantModelOption` type from `mastra/http`).
- Three cohesive read-only caller-JWT tools: `readAbsensiData` (`absensi-readers.ts`), `readLupgReports` (`reports.ts`), and `readLupgOperations` (`lupg-operations.ts`). No service role or arbitrary SQL; reads time out after 15s and return ≤50 rows / ≤10 columns. Names resolve to an exact authorized kelompok or an unresolved-scope card; never widen scope.
- Sensus web sync is admin-only: `sensus-sync` Edge Function stages deterministic source snapshots from desabig; `sensus_sync_runs`/`sensus_sync_items` hold review state; `apply_sensus_sync_items` applies reviewed rows. `participants.is_khusus` ("Khusus" from desabig Keterangan) participates in attendance forms — public form search/submit RPCs and the admin attendance dialog include them (`20260929100000_khusus_attendance_participation.sql`) — but their records are excluded from every rate aggregate (filtered in `aggregateMonthlyRecap`) and census denominators (`fetchCensusParticipants`), stay hidden on public dashboards, and remain ineligible for Intensif. TM has no UI/RLS/RPC access.
- Sensus sync automation: `sensus_sync_settings` (admin-only RLS) holds `auto_apply_new` (auto-create pure-new "Baru" rows on any run — Edge Function calls the apply RPC as service role) and `cron_daily_time` (`HH:MM` WIB). `sensus_sync_cron_configure` RPC (SECURITY DEFINER, admin-gated) schedules pg_cron job `sensus-sync-stage` that POSTs the Edge Function via pg_net with the service role key from Supabase Vault (`sensus_sync_bearer`/`sensus_sync_project_url`) — the Edge Function recognizes that exact token as cron; the public anon key must never count as cron. pg_net's extension registration sits in `public` (not relocatable) — accepted advisor WARN.
- Deleting a participant nulls `sensus_sync_items.matched_participant_id` while `tg_sensus_sync_record_deleted_participant` preserves the former UUID in `deleted_participant_id`; sync run history must not block participant deletion or be cascade-deleted.
- Data View envelope (`src/features/assistant/data-view.ts`) is the only rich-result contract. Tools deterministically select validated tables/Bar/Line/Area/Donut/multi-series/stacked charts; browser re-validates and degrades invalid chart metadata to its evidence table. Conversations persist only sanitized text/valid Data Views in the private `assistant` schema; transient auth/storage availability failures return retryable 503 rather than false sign-out/not-found. The private schema intentionally stays outside browser-facing `database.types.ts`; server storage uses `pg` directly. Model catalogue (`src/mastra/models.ts`) maps 8 public IDs to server-only model names; default `gpt-5.6-terra`, selection persisted in `assistant_model` cookie.
- The LLM endpoint is an Azure-style deployment gateway proxy (`AZURE_OPENAI_ENDPOINT` root path, NOT a standard `*.openai.azure.com` host — it strips its mount prefix before routing). `src/mastra/index.ts` builds the provider with `baseURL` = endpoint as-is, `apiKey` = `AZURE_OPENAI_API_KEY` as-is, `apiVersion` = `AZURE_OPENAI_API_VERSION`, and a custom fetch that rewrites to `{baseURL}/openai/deployments/{deployment}/chat/completions?api-version=...` (other sub-paths 404 "No listener"). GPT-5/reasoning deployments get the 9router-style body transform (`max_tokens` → `max_completion_tokens`, drop non-default `temperature`, drop `reasoning_effort` with tools). Never use `resourceName` + Basic-auth scheme — that produces 401 "invalid subscription key". Missing endpoint/credential fails fast with `AZURE_PROXY_*_MISSING`.
- Chat rendering keeps `MessagePrimitive.Parts` as the ordered component boundary: `AssistantMarkdown` handles safe GFM (raw HTML disabled), registered tool/data UIs remain supported, and fallback tool Data Views render inline with secondary execution metadata. The adapted `@beui/prompt-input` binds directly to the runtime composer; model selection remains in `assistant_model`. Thread-level `ThinkingShimmer` follows `isRunning`, including the pre-token interval, and the runtime viewport owns scrolling.
- Tests: `node --test` on `src/mastra/*.test.mjs`, `src/mastra/tools/*.test.mjs`, `src/features/assistant/*.test.mjs` (HTTP / Data View / navigation / provider seams).

### Data Layer

- **No REST API / axios for fetching.** All data access via Supabase JS client (`src/lib/supabase.ts`). `database.types.ts` holds generated Supabase types (regenerate via `mcp__supabase__generate_typescript_types`). The client is currently **not typed globally** (`createClient(...)` without `<Database>`) to avoid breaking legacy `any`-cast queries in attendance services — LUPG services cast return values to row types locally using `as SomeRow`.
- Service functions: `src/features/<feature>/services.ts` (Absensi pattern) or `src/features/<feature>/services/<name>.service.ts` (LUPG pattern — one file per resource)
- TanStack Query wraps service calls; global `staleTime: 10_000` (10s)
- Axios imported only for error-type detection in QueryClient's `onError` — not for HTTP calls

### Participants Data Model

- `participants` table has `birth_date DATE` and `birth_place TEXT` (both nullable; filled gradually by Team Managers). CHECK constraint: `birth_date IS NULL OR (birth_date <= CURRENT_DATE AND birth_date > '1900-01-01')`.
- `KATEGORI` app-side = `['A', 'B', 'AR', 'APR']` → mapped to DB `lookup_values` values `'GPN A', 'GPN B', 'AR', 'APR'` by `mapKategoriToDb` / `mapKategoriFromDb` in [participants-context.tsx](src/features/participants/context/participants-context.tsx).
- A DB trigger (`tg_participants_auto_promote_gpn`, see below) auto-promotes GPN A → GPN B when `calculate_age(birth_date) >= 23`. Never demotes. Never touches AR/APR. Spec: [docs/superpowers/specs/2026-04-30-participant-birthdate-autoswitch-design.md](docs/superpowers/specs/2026-04-30-participant-birthdate-autoswitch-design.md).
- Public register form (`/register/add-participant`) collects `birth_date` + `birth_place` into `pending_participants`; `approvalService.approve()` carries them into `participants` on approval, so the trigger auto-promotes qualifying approvals.

### LUPG Data Model (Supabase)

All LUPG tables prefixed `lupg_`. Container pattern: one `lupg_monthly_reports` row per kelompok per month (`draft` → `submitted` lifecycle), with child tables referencing it:
- `lupg_sensus` (master) + `lupg_sensus_snapshots` (frozen at submit via DB trigger)
- `lupg_program_definitions` / `lupg_program_reports` (generic: Turba, GOMA, GMKM, PHQ, Sholat ACR, Nikah JM). GMSU is the `SHOLAT_ACR` program and remains visible in monthly report input even when its definition is inactive; it uses the generic Sensus, Realisasi, percentage, and Keterangan fields.
- `lupg_metric_definitions` / `lupg_metric_reports` (configurable; seed = 5 attendance % metrics)
- `lupg_sarpras_items` / `lupg_sarpras_reports` (14 seeded items, global checklist)
- `lupg_shodaqoh` (1:1 with monthly report)
- `lupg_monthly_reports.last_edited_at` / `last_edited_by` track the latest content edit across all report sections. Child-table triggers update them; Sensus uses `lupg_upsert_sensus_for_report()` because its rows are scoped by kelompok rather than report.
- Mustin meeting attendance is stored per report in `mustin_attendance_kk` and `mustin_sensus_kk`; `mustin_attendance_percent` is generated as attendance/sensus, or `NULL` when sensus is zero. Both counts are required on draft → submitted and attendance may not exceed sensus.
- `lupg_monthly_report_edit_history` is append-only audit history for report-owned child edits and report lifecycle transitions (`SUBMIT` / `REOPEN`). Triggers call the fixed-search-path `fn_lupg_record_monthly_report_edit()` helper; Sensus records through the atomic `lupg_upsert_sensus_for_report()` RPC. The admin-only LUPG dashboard uses `lupg_get_monthly_audit_dashboard(month)` to return every kelompok's month report and complete inline history in one parent-scoped read. Never grant browser writes to the history table.
- `lupg_mustin_notes` + `lupg_mustin_templates` (templates seed the per-report notes; see `mustin-section.tsx`)
- PHQ uses `lupg_phq_participants`, `lupg_phq_meetings`, `lupg_phq_progress`, `lupg_phq_attendance`, and `lupg_phq_monthly_notes`; APR/AR Intensif use `lupg_intensif_activities` and `lupg_intensif_attendance`. Admins have all-kelompok access; MT is restricted to `user_kelompok_id()` by RLS, including child rows through their meeting/activity parent.
- `list_lupg_intensif_candidates(p_program_code, p_kelompok_id)` is a `SECURITY DEFINER` RPC with execute granted only to `authenticated`. It accepts only `APR_INTENSIF`/`AR_INTENSIF`; for MT it ignores the supplied `p_kelompok_id` and uses `user_kelompok_id()` server-side. Do not rely on the browser-provided kelompok for MT candidate scope.

**Target Capaian Materi import/recap**: regional workbook imports inherit merged `Materi` cells only across following non-empty `Detail Materi` rows in the same month. Empty-detail rows are filtered at the shared active-item service boundary and are not shown or counted. Quran/Hadith `Ayat/Hal` `Dari`/`Sampai` values stay attached to each detail row. Monthly entry uses flat category groups with always-visible percentage inputs and optional inline notes; single-field blur saves must not reset omitted report fields. The shared internal/public/PPTX recap renderer merges consecutive equal Materi labels with native table `rowSpan`.

Target Materi uses its own `CharacterTargetLevel` / `TARGET_LEVELS` in `utils/character-targets.ts`: `PAUD`, `ACR_1`–`ACR_6`, `APR`, `AR`, `GPN`. Collective Penerapan 29 Karakter keeps `CharacterMonitoringLevel` / `CHARACTER_LEVELS` (`ACR`, `APR`, `AR`, `GPN`); attendance and sensus categories also stay unchanged. Migration `20261026142812_expand_character_target_levels.sql` relabels former ACR target templates/items as PAUD in place, preserving item IDs and saved report values.

Browser imports and the authenticated parser API share `utils/character-target-import.ts`; ExcelJS remains dynamically imported. Read only merged-cell masters, carry Materi/category within the month column's scope, and preserve source sheet/row references. Recognized filenames select the import level; an explicit selection remains authoritative. The supplied ACR-3 workbook intentionally shares its KELAS 2 heading with class 2 (confirmed by the user), so its filename selects ACR Kelas 3 and the heading difference is informational. Supplied fixtures omit class 4; support its category without inventing its materials. Run `node --test --test-concurrency=1 src/features/lupg/config/*test.mjs src/features/lupg/recap/presentation/slide-renderers/character-recap-utils.test.mjs` for source-workbook and scope regressions.

**Penerapan 29 Karakter assessment**: `lupg_character_monitoring_reports.status` is nullable (`NULL` = Belum dinilai) and accepts `needs_guidance`, `not_applied`, `in_progress`, `consistent`, or `established`. `needs_guidance` means Perlu Pembinaan and requires a non-empty row-specific note; the note constraint is `NOT VALID` so historical coaching rows without notes remain visible for correction while new/edited rows are enforced. This assessment is collective per `jenjang × konteks penerapan`, not per participant or per individual character. Keep this status model separate from the legacy `lupg_character_target_reports.status` field. Presentation values map to `0%`, `30%`, `70%`, `85%`, and `100%` respectively; Desa is the rounded mean of assessed kelompok only, while unassessed values remain blank.

### Sensus Auto-Sync (participant-derived)

Categories `GPN_A`, `GPN_B`, `AR`, `APR`, `PAUD`, `ACR` are **auto-derived** from the `participants` table — not manually entered (PAUD/ACR joined in `20260930010000_sensus_paud_acr_derived.sql`, overwriting their old manual numbers). The pipeline:
- **View** `lupg_sensus_participant_derived` (SECURITY INVOKER): aggregates active participants by `group_id × category × gender`. Covers all six categories.
- **Sync function** `lupg_sync_derived_sensus(p_kelompok_id)`: zero-out then upsert derived counts into `lupg_sensus`. Handles count→0 when participants leave.
- **Trigger** `tg_participants_sync_sensus` (AFTER INSERT/UPDATE OF status_active, category_id, group_id, gender OR DELETE): auto-calls sync for affected kelompok(s), including old kelompok on group transfer.

Only `PENDIDIK_MT` and `PENDIDIK_MS` remain **manual entry**. PAUD is included in Generus sensus totals and presentation decks only; never add it to attendance, PHQ, or program categories. The frontend uses `DERIVED_SENSUS_CATEGORIES` set in [constants.ts](src/features/lupg/constants.ts) to render derived categories as read-only.

**RLS helpers (already in DB)**:
- `user_role()`, `user_kelompok()`, `user_kelompok_id()` — read from `auth.jwt() -> 'app_metadata'`
- `lupg_mr_readable(mr_id)`, `lupg_mr_writable(mr_id)` — EXISTS subqueries against monthly_reports for child-table policies

**Critical RLS nuance**: UPDATE policies on `lupg_monthly_reports` use separate `USING` (OLD row, team_manager needs `locked=false`) and `WITH CHECK` (NEW row, only scope match, NO locked check) — otherwise the submit-sets-locked flow fails WITH CHECK on the new row.

### Postgres triggers & helpers

- **`tg_lupg_monthly_report_submit` + `tg_lupg_monthly_report_snapshot`** on `lupg_monthly_reports`: enforce lock + `submitted_at`/`submitted_by` on `draft → submitted`; snapshot master sensus into `lupg_sensus_snapshots`; block team_manager from `submitted → draft` (admin unlock path).
- **`tg_participants_auto_promote_gpn`** on `participants` (BEFORE INSERT OR UPDATE OF birth_date, category_id): rewrites `category_id` from GPN A → GPN B when `calculate_age(NEW.birth_date) >= 23`. `SECURITY INVOKER` + `SET search_path = public, pg_temp`.
- **`tg_participants_sync_sensus`** on `participants` (AFTER INSERT OR UPDATE OF status_active, category_id, group_id, gender OR DELETE): auto-syncs `lupg_sensus` from participant data for GPN_A, GPN_B, AR, APR via `lupg_sync_derived_sensus()`. The trigger wrapper `fn_participants_sync_sensus()` is `SECURITY DEFINER` + `SET search_path = public, pg_temp` so authenticated participant writes can sync derived counts without granting direct RPC access to `lupg_sync_derived_sensus()`.
- **`calculate_age(DATE) RETURNS INT`** — day-accurate age helper, IMMUTABLE SQL. Used by the auto-promote trigger.
- **PHQ controller ruling:** `lupg_phq_participants.kelompok_id` and `lupg_phq_meetings.kelompok_id` are immutable after creation (`tg_lupg_phq_*_kelompok_immutable`). Do not implement a parent kelompok transfer UI or bypass this trigger; create a new correctly scoped record instead. Progress and attendance triggers require their participant and meeting to have the same kelompok.

**When adding new Postgres functions**: always set a fixed `search_path` (`SET search_path = public, pg_temp` or empty string) to satisfy the `function_search_path_mutable` advisor. Prefer `SECURITY INVOKER`. Only use `SECURITY DEFINER` when cross-role access is required, and document the reason.

### State Management (3 layers)

1. **Zustand**:
   - `src/stores/auth-store.ts` — user, session, accessToken, role, kelompok
   - `src/stores/workspace-store.ts` — active workspace (absensi|lupg)
2. **TanStack Query** — all server/async state
3. **React Context** (`src/context/`) — UI state (theme, layout, sidebar, search). Feature contexts manage dialog `open` + `currentRow`

### DB-to-App Data Mapping (Absensi)

Absensi uses full category names in DB (`'GPN A'`, `'GPN B'`, `'Anak Remaja'`, `'AR'`, `'APR'`) but short codes in app (`'A'`, `'B'`, `'AR'`, `'APR'`). Mapping is duplicated across three files — keep them in sync when adding a kategori:
- `src/features/participants/context/participants-context.tsx` — primary `mapKategoriToDb` / `mapKategoriFromDb`
- `src/features/approvals/services.ts` — inline `mapDbCategoryToInternal` inside `getActiveParticipants`
- `src/features/forms/services.ts` — `mapInternalToDbCategories` (note: AR also maps to legacy `'Anak Remaja'`)

LUPG tables use canonical snake_case codes end-to-end (`ACR`, `APR`, `AR`, `GPN_A`, `GPN_B`, etc., see `src/features/lupg/constants.ts`).

### Feature Module Patterns

**Absensi (existing)** — each feature in `src/features/<feature>/`:
- `index.tsx` main page, `services.ts` queries, `components/`, `types.ts`, context/provider with `useDialogState`

**LUPG (Phase 1+)** — each feature in `src/features/lupg/<sub-feature>/`:
- Sub-features: `monthly-reports/`, `sensus/`, `recap/`, `mustin/`, `config/`, `dashboard/`, `programs/`, `presentation/`
- Shared services at `src/features/lupg/services/*.service.ts` (one file per resource)
- Shared hooks at `src/features/lupg/hooks/use-lupg-queries.ts` (all TanStack Query wrappers in one file)
- Shared: `types.ts` (Row types from `@/lib/database.types`), `constants.ts` (CATEGORY_CODES, PROGRAM_CODES, MUSTIN_STATUS_LABELS), `utils/month-utils.ts` (currentMonthKey, formatMonthLabel, shiftMonth, etc.), `components/` (MonthPicker, ReportStatusBadge, KelompokSelector)

### Dialog/CRUD Pattern

Absensi features use a provider holding `open` (dialog type string) and `currentRow`; a `Dialogs` component renders based on `open`.

LUPG Config (`src/features/lupg/config/*-tab.tsx`) uses react-hook-form + zod + shadcn `Dialog`/`AlertDialog` directly per tab (simpler than context provider since each tab is isolated).

### Table Pattern

TanStack Table v8 with shared components in `src/components/data-table/`. `useTableUrlState` hook syncs pagination/filters to URL search params. LUPG uses plain shadcn `Table` (read-only aggregations, no sorting/filtering needed so far).

Responsive tables (e.g. participants) use Tailwind container queries: the parent scroll container has `@container/content` (set in [authenticated-layout.tsx](src/components/layout/authenticated-layout.tsx)), and columns hide at breakpoints via `meta.className = cn('hidden @2xl/content:table-cell')`. Long cell values wrap with `whitespace-normal wrap-break-word max-w-[Nch]` (use Tailwind v4 canonical `wrap-break-word`, not legacy `break-words`).

### Edit Form Auto-Save Pattern (LUPG)

LUPG monthly report sections auto-save on blur per field:
- Each section uses local `useState` seeded from fetched row; `useEffect` re-syncs when `existing?.id` or `updated_at` changes
- `onBlur` handler calls `upsert*` mutation; error → toast via sonner
- No react-hook-form at section level (kept simple); form validation runs at submit-time only via the submit trigger + client checks
- Rows that come from templates (e.g. `mustin-section`) should offer the same "Hapus" action as free rows — once a template-backed note is deleted it reappears in the "Topik template yang belum ditambahkan" strip for re-adding

### Auto-promote / server-rewrite detection pattern

When a DB trigger may silently rewrite a column on INSERT/UPDATE (e.g. `category_id` on `participants`), mutations should `.select()` the affected column back and compare to the submitted value. See `createMutation` / `updateMutation` in [participants-context.tsx](src/features/participants/context/participants-context.tsx):
- On create, the form always has the kategori; compare submitted vs. returned → toast.
- On update, if kategori was not touched but `birthDate` was, **pre-read** the current category first (via a second `.select()` call), because only then can the client tell whether the trigger fired. The pre-read error is thrown, not swallowed.

### Export PDF + Presentation Mode (Phase 2)

- **Export PDF**: `window.print()` with inline `<style>@media print` in Rekap Desa + Tailwind `print:hidden` / `print:break-inside-avoid` / `print:shadow-none` utilities. No PDF lib dependency.
- **Presentation mode**: `/admin/lupg/recap/present?month=YYYY-MM` renders `<Presentation>` in `fixed inset-0 z-50` overlay. Slide list built via `buildSlides()` in `src/features/lupg/recap/presentation/slides.tsx`. Keyboard: `←/→/Space/PageDown/PageUp/Home/End/Esc`. Fullscreen via native `requestFullscreen()` API.
- **PPTX export**: browser-side capture using `html-to-image` and `pptxgenjs`. Slides are rendered into an offscreen iframe, paginated, and captured as 2560×1440 PNGs before being compiled into widescreen PPTX. Text and DOM contents are sanitized for XML 1.0 disallowed characters (`[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]`) via `xml-sanitize.ts` to prevent SVG `<foreignObject>` parser rejections on pasted vertical tabs / control characters.

### Public Dashboard Sharing

Public read-only attendance dashboards shareable via token-based links (`/share/dashboard/$token`):
- **Table** `public_dashboard_shares` — admin-created share configs with `displayMode: 'monthly' | 'forms'`, `formMode: 'all' | 'selected'`, `visibleSections` (JSON, controls which dashboard sections render), `token` (auto-generated). RLS: admin-only CRUD.
- **RPC** `get_public_dashboard_payload(p_token, p_month)` — `SECURITY DEFINER` (required for anon access). Returns share config + forms + attendance records + census participants. **Privacy**: when `followUp` section is disabled, participant/attendance/census identifiers are replaced with deterministic md5 surrogate keys — real UUIDs are never exposed on public links. When `followUp` is enabled, real ids are returned (needed for the follow-up table).
- **Frontend**: [src/features/public-dashboard/](src/features/public-dashboard/) — `PublicDashboardPage` renders a read-only `MonthlyFormDashboard` with workspace-aware form selector. Monthly mode supports month navigation; fixed-forms mode aggregates across selected events.
- **Authority boundary**: anonymous clients do not read `attendance` or `participants` directly. Public participant search and attendance submission use active-form-scoped RPCs (`search_form_participants`, `submit_attendance_guarded`), while shared dashboards poll `get_public_dashboard_payload` every 15 seconds when the realtime log is enabled.
- **SSR/OG**: `api/share/dashboard/[token].ts` — server-side handler for Open Graph meta tags (no auth headers leaked in response).

### Public LUPG Presentation Sharing

LUPG presentation decks can be shared per `month × scope` through
`/share/lupg/presentation/$token`:
- **Table** `lupg_presentation_shares` — one row per month for Desa or per
  month + kelompok. RLS lets `super_admin`/`admin` manage every scope and
  `team_manager` only their own kelompok; anon has no table access.
- **Tokens** are server-generated. Toggling `is_active` keeps the URL;
  `rotate_lupg_presentation_share` immediately invalidates the previous URL.
- **Public payload** comes from
  `get_public_lupg_presentation_payload(token)`; it exposes only presentation
  fields scoped to the link, including the current live sensus master/derived
  cells (not month snapshots), never submitter/audit identities, and is executable
  only by the anonymous role used by the Edge Function.
- **Private photos** remain in `lupg-activity-photos`.
  `supabase/functions/lupg-public-presentation/index.ts` is deployed with
  `verify_jwt=false`, validates the capability token through the public RPC,
  and uses the project secret only to create one-hour signed URLs for photo
  paths already returned by that RPC.
- Internal and public routes both use
  `PresentationPlayer` + `buildSlides(PresentationData)`; do not add a
  second public deck renderer. Both surfaces support browser-side PPTX export
  via `exportPresentationPptx`.

### Public LUPG Program Analytics Sharing

Desa Overview can be shared with submitted-month history through
`/share/lupg/program-analytics/$token` — one active token browses submitted
months via a validated `?month=YYYY-MM` param with fallback to the share month:
- `lupg_program_analytics_shares` stores one Desa-only share per first-of-month
  date. RLS permits only `super_admin`/`admin` to manage share rows; token
  rotation immediately invalidates the previous public route. The existing token
  remains the capability boundary; the requested month only selects among
  submitted public data.
- `get_public_lupg_program_analytics_payload(token, month)` returns allowlisted
  aggregates, full Mustin topic/decision text, submitted-month documentation
  captions grouped by kelompok, available month keys, and the live Desa sensus
  aggregate. The selected month must have a submitted report or falls back to
  the share month; its trailing 12-month chart aggregate includes draft and
  submitted program values to match Desa Overview. Details and photos stay
  bounded per request — only the selected month is returned. Report rows and
  selected-month details are limited to `submitted`; Mustin status, UUIDs, PIC,
  deadlines, and audit identities are omitted.
  The fixed-search-path `SECURITY DEFINER` function is the public data entry
  point for this feature.
- Private storage paths are not returned in the public payload.
  `get_public_lupg_program_analytics_photo_paths(token, month)` is executable only by
  `service_role`; `supabase/functions/lupg-public-program-analytics/index.ts`
  uses it to sign one-hour URLs from `lupg-activity-photos`.
- Internal and public surfaces render `DesaOverviewDashboard`; public mode is
  read-only and uses synthetic kelompok, note, and photo keys instead of DB
  identifiers. The public route does not query protected LUPG tables.

### UI Components

- `src/components/ui/` — shadcn/ui primitives (excluded from ESLint). Add new ones via shadcn CLI. Note: `accordion` primitive is NOT installed (LUPG Rekap Desa Mustin section falls back to flat grouped list).
- `src/components/layout/` — app shell (sidebar, header, nav)
- `src/components/date-picker.tsx` — reusable `<DatePicker>` with disable-future + disable-before-1900 logic and Indonesian locale (`dd MMM yyyy`). Used by participant/attendance/settings/forms dialogs — keep callers in sync if the signature changes.
- Icons: Lucide React. Charts: Recharts (currently used only in attendance dashboard)

## Code Conventions

- `no-console: error` — no `console.log` in production code
- `@typescript-eslint/consistent-type-imports` — use `import { type Foo }` (inline type imports)
- `no-duplicate-imports` — enforced
- Unused vars must be prefixed with `_`
- Path alias: `@/` maps to `src/`
- Theme tokens are CSS variables in `src/styles/theme.css`
- Preferences (theme, sidebar, active workspace) stored in cookies, not localStorage
- **Navigate-with-dynamic-path in TanStack Router v1**: `WORKSPACE_DEFAULT_PATH` values are typed as `LinkProps['to']` to avoid `as never` casts on `navigate({ to })` / `redirect({ to })`
- Operator precedence: TS flags `x ?? y || z` as TS5076 — add parens: `x ?? (y || z)`
- **Date validators in zod**: prefer `.refine((d) => d <= new Date(), { message: ... })` over `.max(new Date(), ...)`. The latter captures the bound at module-load time and goes stale after midnight in long-lived SPA sessions.
- **Tailwind v4 canonicals**: prefer `wrap-break-word` over `break-words`, `w-35` over `w-[140px]`, etc. The editor flags non-canonical classes via `suggestCanonicalClasses`.

## Workspace URL Convention

- Existing Absensi routes (Phase 1a did NOT migrate) remain at `/admin/<feature>` — e.g., `/admin/dashboard`, `/admin/participants`, `/admin/attendance`, `/admin/forms`, `/admin/approvals`, `/admin/manage-role`.
- LUPG routes all under `/admin/lupg/*`: `dashboard`, `reports`, `reports/$monthlyReportId`, `recap`, `recap/present`, `mustin`, `programs`, `presentation`, `sensus`, `config`, PHQ (`phq/summary`, `phq/participants`, `phq/progress`, `phq/attendance`), `apr-intensif`, and `ar-intensif`.
- The spec called for migrating Absensi to `/admin/absensi/*`; this is deferred. Current sidebar-data-absensi entries point to `/admin/*` (not `/admin/absensi/*`).

## Database Migrations

Schema changes are tracked in `supabase/migrations/` as timestamped `.sql` files. These are the **source of truth** for DB structure — they document what's been applied to the live Supabase project so fresh/staging DBs can be reproduced. Apply changes to live DB first (via Supabase MCP `apply_migration`), then create/commit the corresponding `.sql` file. Key migrations:

- `20260629000000_public_dashboard_shares.sql` — `public_dashboard_shares` table, constraints, RLS, RPC `get_public_dashboard_payload`
- `20260701000000_sensus_participant_auto_sync.sql` — view `lupg_sensus_participant_derived`, sync function, participant trigger
- `20260703042233_harden_participant_sensus_sync_trigger.sql` — runs participant sensus sync trigger wrapper as `SECURITY DEFINER` and keeps the sync helper non-callable by anon/authenticated roles
- `20260719000000_update_lupg_character_assessment_scale.sql` — nullable five-state collective character assessment, conservative legacy mapping, and required coaching-note constraint
- `20260722000000_harden_browser_authority_surfaces.sql` — removes broad anonymous attendance/participant access, adds form-scoped public RPCs, hardens Absensi/LUPG team boundaries, report audit fields, derived sensus, photo storage paths, and privileged function grants
- `20260813000000_lupg_presentation_sharing.sql` — per-month/scope presentation shares, role-scoped RLS, token rotation RPC, and public presentation payload RPC
- `20260820000000_mt_phq_intensif.sql` through `20260820230000_add_intensif_candidate_rpc.sql` — MT role, PHQ and Intensif tables/RLS, scope and attendance triggers, immutable PHQ parent kelompok controller rule, progress mastery percent, and scoped Intensif candidate RPC
- `20260905000000_track_lupg_monthly_report_last_editor.sql` — report-level last-editor audit fields, child-content touch triggers, scoped editor-name lookup, and atomic Sensus save + report touch RPC
- `20260929000000_sensus_sync.sql` through `20260929070000_sensus_sync_pg_net_schema.sql` — desabig web sensus staging (runs/items, RLS, apply RPC), admin automation settings + `pg_cron` scheduling RPC, auto-apply of pure-new rows from the `sensus-sync` Edge Function (deployed with `verify_jwt=false`; handler authenticates cron via env key or the service_role-only vault-comparison RPC), and admin-only run history
- `20260929100000_khusus_attendance_participation.sql` — re-creates `search_form_participants` and `submit_attendance_guarded` without the khusus exclusion so Khusus participants can fill attendance; public dashboard and Intensif guards unchanged
- `20260929110000_sensus_sync_preserve_name_on_resolve.sql` — similar-resolve apply overwrites birth_date/category/khusus from desabig while preserving the existing participant name
- `20260930000000_sensus_sync_apply_reconcile.sql` — `sensus_sync_reconcile_applied()` marks identical pending rows (same normalized name/kelompok/gender + identical source fields) as applied across ALL runs, so a person applied in one run no longer stays pending in others; runs at the end of every apply and stage. Applied new-participant rows record the created participant id. Admin run deletion is a direct RLS-gated table delete (items cascade).
- `20261024000000_allow_synced_participant_deletion.sql` — preserves the deleted participant UUID in sync audit rows and changes their live participant FK to `ON DELETE SET NULL`, so sensus history no longer blocks participant deletion.
- `20260906000000_lupg_submission_editor_label.sql` + `20260906010000_lupg_monthly_report_edit_history.sql` (+ `.01`–`.05` fixups) — submitted_by label column, append-only `lupg_monthly_report_edit_history` audit table, lifecycle/history triggers, bounded single-report history RPC, and complete admin-only all-kelompok monthly audit dashboard RPC
- `20260923041020_lupg_program_analytics_sharing.sql` — admin-only month-scoped Desa share tokens, a submitted-only public payload RPC, and a service-role-only photo-path RPC
- `20260923154924_expand_lupg_program_analytics_sharing.sql` — submitted-month history selection, trailing 12-month analytics, and selected-month photo signing boundaries
- `20260929030000_khusus_attendance_guards.sql` — excludes Sensus-only (`is_khusus`) participants at public search/submission/dashboard and direct Intensif attendance authority boundaries, and requires candidate-bearing sync rows to resolve a participant before apply
- `20260929040000_sensus_sync_cron_autoapply.sql` — enables `pg_cron`/`pg_net`, adds admin-only `sensus_sync_settings` (`auto_apply_new`, `cron_daily_time`), `sensus_sync_cron_configure` schedule RPC (WIB→GMT daily job posting the Edge Function with a vault-held service-role bearer), and widens `apply_sensus_sync_items` to the server-only service-role caller for auto-apply
- `20261007000000_lupg_mustin_attendance.sql` + `20261007010000_harden_submitted_mustin_attendance.sql` — add per-report Mustin household attendance/sensus, generated percentage, relational checks, and mandatory submission validation for transitions and later edits

## Known Debt / Future Improvements

These are acknowledged gaps worth folding into future work rather than silent surprises:

- **Centralize kategori DB-value mappings.** `'GPN A' | 'GPN B' | 'AR' | 'APR'` (DB) vs `'A' | 'B' | 'AR' | 'APR'` (app) strings are inlined across `participants-context.tsx`, `approvals/services.ts`, `forms/services.ts`, `lib/storage.ts`, `seed-data.ts`, `RegisterParticipantForm.tsx`, `PublicAttendanceForm.tsx`, dashboard-recap service. A single `KATEGORI_DB_VALUES` map in [src/lib/schema.ts](src/lib/schema.ts) would prevent the "forgot to add APR to mapper X" class of bug that recurs when new categories are introduced.
- **Extract `toDateOnly` / `fromDateOnly` helpers to `src/lib/utils.ts`.** Currently scoped inside `participants-context.tsx`; `approvals/services.ts` open-codes the same `format(..., 'yyyy-MM-dd')` pattern.
- **Legacy `src/lib/storage.ts`** still hardcodes `kategori: 'A' | 'B' | 'AR'` (no APR). Not breaking because Supabase is authoritative — consider deleting.
- **Pre-existing `SECURITY DEFINER` advisor WARNs** on `lupg_get_submitter_display`, `get_public_dashboard_payload`, `promote_eligible_gpn`, `submit_pending_attendance_guarded`. These are intentional (public link RPC + admin functions), but tighten `search_path` or document justification when feasible. Newer functions (`calculate_age`, `fn_participants_auto_promote_gpn`, `fn_participants_sync_sensus`) are hardened with fixed `search_path`; for trigger-only definer wrappers, revoke direct anon/authenticated execute where possible.
- **No scheduled job for daily re-evaluation.** GPN A → GPN B promotion is lazy (only fires when a participant row is inserted or its `birth_date` / `category_id` is updated). Participants who cross the 23-year threshold without being edited stay GPN A until a TM touches them. A nightly pg_cron job is the natural follow-up.
- **Absensi → `/admin/absensi/*` URL migration** was scoped in Phase 1a but deferred. Sidebar entries still point at `/admin/*`. If/when migrated, update `ROUTE_ACCESS` keys (prefix-matched) and sidebar-data-absensi in lockstep.
- **`accordion` shadcn primitive not installed** — Rekap Desa Mustin falls back to a flat grouped list. Install if you need collapsible groups.

- **`extension_in_public` advisor WARN for `pg_net` is a platform artifact.** Supabase preinstalls/registers the extension in `public` while its functions live in `net`; drop+recreate lands back in `public` (and clears `net._http_response` diagnostics). Documented, do not churn it.
## Agent skills

### Issue tracker

Issues and PRDs are tracked in this repository’s GitHub Issues via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical triage roles use their default GitHub label names. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: root `CONTEXT.md` and `docs/adr/`. See `docs/agents/domain.md`.

### Presentation decorations and cursor navigation

- `SlideSurface` owns palette-aware Swiss-minimal content decoration. Renderers preserve their `slideKey`, `slideNumber`, and `DecorationKind` API; `getDecorationSignature()` selects one or two cropped corner bubbles and exports their matching bounds. Keep bubbles behind content and noninteractive, never add botanical, dot-grid, path, or line motifs; cover and closing remain standalone and byte-identical.
- Main slides and inert thumbnails use the same 1280 × 720 size container before scaling. Do not introduce global SVG IDs shared across thumbnail/main renders.
- `PresentationPlayer` offers fullscreen-only mouse navigation by canvas half (left previous, right next) with static native SVG cursors, plus horizontal touch swipes in both modes. Tables, cards, text, images, captions, and ordinary scroll areas remain eligible. `navigation.ts` excludes native controls, editable content, interactive ARIA widgets, Radix popovers, Recharts, and `data-presentation-no-navigation`. Letterbox clicks and touch taps do not navigate; accessible footer buttons work at every viewport size and in fullscreen. Keep the Mustin Space shortcut and ignore presentation shortcuts while editing or using settings.
- Browser regression check: open `/src/features/lupg/recap/presentation/navigation.browser-test.html` through the Vite dev server.

### Presentation slide selection

- `usePrivateDeck` remembers hidden logical slide keys per signed-in user, report month, and Desa/kelompok on the device. Documentation uses individual `photo:<id>` keys before pagination. Playback and PPTX apply the same selection before slide numbering, capture variants, or table pagination.
- `lupg_presentation_shares.selected_slide_keys` is the published allowlist. SQL NULL preserves the legacy full deck. Editing a private selection never updates a published link until the publisher explicitly applies it. The token RPC projects permitted data before the Edge Function signs photo URLs. Keep the full-source RPC inaccessible to browser roles. New slide kinds that need public data must update this projection.
