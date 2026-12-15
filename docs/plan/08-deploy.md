# Phase 08: Deploy

## Goal

Run Surco publicly at $0: the backend on Oracle Cloud Always Free with k3s (API Deployment plus a daily CronJob), the database on Supabase free, and the frontend on Cloudflare Pages or Vercel Hobby. Secrets are handled properly, Supabase is kept from pausing, and there is basic monitoring. Every step that could cost money is flagged and approved first.

## Read first

- `docs/plan/00-overview.md` (Architecture)
- `docs/plan/STATUS.md` (decisions log: hosting choices)
- `docs/plan/03-backend.md` (daily job and settings tasks only)

## Tasks

- [ ] **Backend host decision (pending user).** Oracle + k3s may not be needed. Compare $0 options for a Python service with GDAL/rasterio and a daily job (e.g. Oracle Always Free, other free container hosts, or a daily job run elsewhere), with verified limits, and ask the user. If Oracle is dropped, rewrite the k3s tasks below.
- [ ] **Cost review first.** List, for user approval, every account and resource: Oracle Cloud (card required at signup; Always Free shape limits; idle-instance reclamation policy), Supabase free limits (DB size, pause-after-inactivity rule), Cloudflare Pages or Vercel Hobby terms (Vercel Hobby is non-commercial), domain (optional; costs money), and Open-Meteo non-commercial terms. Verify each limit on the official pages and record it under Verified. **Stop until approved.**
- [ ] Oracle VM: an Always Free shape only. Set a budget alert at $0.01 and stay on the free tier only, with no upgrade to Pay As You Go unless the user explicitly approves.
- [ ] k3s install, firewall (only 80/443 and SSH from the user's IP), Traefik ingress (bundled) with Let's Encrypt TLS.
- [ ] Worker image: multi-stage Dockerfile (uv), non-root, built for **arm64** (Ampere A1). Registry choice must be free (e.g. GHCR public or a registry on the VM); record it.
- [ ] Manifests in `infra/k8s/`: Namespace, Deployment + Service + Ingress for the API, a CronJob for `surco-worker daily` (`concurrencyPolicy: Forbid`, a schedule after the typical Sentinel-2 availability for the region, history limits), and resource requests and limits sized to the free VM.
- [ ] Secrets: k8s Secrets created from a local, git-ignored file. Never commit rendered secrets. Document the procedure. Optionally use sealed-secrets or SOPS; that's a stack change, so ask first.
- [ ] Supabase: run the migrations, use the pooled connection string, and enable PostGIS. Supabase free pauses after inactivity; the daily CronJob's DB writes count as activity. Verify that, and add a lightweight keepalive query if it isn't enough.
- [ ] Frontend deploy: connect the repo, set `NEXT_PUBLIC_API_URL`, restrict API CORS to the production origin.
- [ ] Monitoring (free): `/health` checked by a free uptime monitor (record which one and its terms), CronJob success visible via `kubectl get jobs`, plus a `last_daily_run` timestamp exposed on `/health`. Logs via `kubectl logs`; no paid APM.
- [ ] Backups: a weekly `pg_dump` from the VM (CronJob) to the VM disk with rotation, within the free storage.
- [ ] Runbook in `infra/README.md`: deploy, roll back, rotate secrets, rerun a backfill, recover a paused Supabase.

## Acceptance criteria

- The public frontend URL loads the dashboard against the production API over HTTPS.
- The CronJob ran successfully at least twice on consecutive days (evidence: job history and new observations).
- No secret appears in git, images or client bundles (grep the built JS for the DB host and keys).
- Billing pages show $0 accrued, and the budget alert is configured. Screenshot or note under Verified.
- Supabase hasn't paused during a 7+ day observation window.

## Out of scope

Autoscaling, multi-region, paid domains (unless approved), CI/CD pipelines (no Actions minutes).

## Gotchas

- Oracle Always Free Ampere capacity is often unavailable in popular regions. Retry, or pick a less busy home region (the region can't be changed later).
- Oracle may reclaim idle Always Free instances. Check the current policy and keep CPU usage above the stated threshold only if it is legitimately needed.
- arm64 images: rasterio wheels for `aarch64` exist for recent versions; verify before building.
- The Supabase direct connection may be IPv6-only. Use the pooler if the VM lacks IPv6.
- Never upgrade any account tier to remove a limit without asking.

## Verified

_(empty: free-tier limits with source URLs and dates, uptime monitor, registry, Supabase pause rule)_
