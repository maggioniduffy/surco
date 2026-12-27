# Phase 08: Deploy

## Goal

Run Surco publicly with a $0 target: the API as a Google Cloud Run service, backfills and the daily update as Cloud Run jobs (Cloud Scheduler starts the daily one), the database on Supabase free, and the frontend on Vercel Hobby. Secrets are handled properly, Supabase is kept from pausing, and there is basic monitoring. Every step that could cost money is flagged and approved first.

## Read first

- `docs/plan/00-overview.md` (Architecture)
- `docs/plan/STATUS.md` (decisions log: hosting choices)
- `docs/plan/03-backend.md` (daily job and settings tasks only)

## Tasks

- [x] **Backend host decision.** Cloud Run, chosen by the user on 2026-12-27 over Render, Oracle, Fly.io, Koyeb and Hugging Face. See Verified.
- [ ] **Cost review first.** List every account and resource for user approval: Google Cloud (payment method required; usage past the free tier is billed), Supabase free, Vercel Hobby (non-commercial), Open-Meteo (non-commercial), domain (optional; costs money). Close the open limits under Verified. **Stop until approved. Create no account or resource before that.**
- [x] Code, before any cloud resource exists:
  - [x] `surco-worker backfill` works through the queued fields one at a time. One job runs at once (advisory lock); a second one exits, and the first looks again before it stops. Fields left `running` by a stopped job are picked up;
  - [x] with `BACKFILL_JOB` set, `POST /fields` and `POST /fields/{id}/backfill` queue the field and start the job; unset, the API keeps the in-process queue. If the start fails, the field ends as `failed` and can be retried;
  - [x] no grid prefetch after the response on Cloud Run. The web app already requests the neighbouring dates;
  - [x] the daily job updates only finished fields incrementally. Others get a full pass, so an interrupted backfill can't end as `done` with gaps;
  - [x] the rate limiter keys on the last `X-Forwarded-For` entry on Cloud Run (`K_SERVICE` set);
  - [x] the server listens on `$PORT`;
  - [x] `last_daily_run` on `/health`: the last daily run without errors (migration `003_job_runs.sql`).
- [ ] On the first deploy, send a forged `X-Forwarded-For` and confirm that Cloud Run appends the real address last. The docs don't say so.
- [ ] Container: one non-root `linux/amd64` image for the API and the jobs (`infra/docker/Dockerfile.worker`, written; the jobs override the command), built locally and pushed to Artifact Registry in the same region. Add a cleanup policy so storage stays under 0.5 GB.
- [ ] Google Cloud project in `us-west1` (Oregon, close to the Sentinel-2 bucket in `us-west-2`). Set a billing alert and a Cloud Run spend cap; the user approves the amount.
- [ ] Cloud Run service (API): request-based billing, min instances 0, max instances 1 (the rate limiter is in memory), 1 vCPU, 512 MiB to start.
- [ ] Cloud Run jobs: `backfill` and `daily`. One task each and few retries. The `backfill` timeout must cover the whole queue, not one field.
- [ ] Cloud Scheduler: one daily trigger for `daily`, after the typical Sentinel-2 availability for the region.
- [ ] Service accounts with the least access: the API may only run the `backfill` job (`roles/run.invoker` on it), the scheduler may only run `daily`.
- [ ] Secrets: `DATABASE_URL` in Secret Manager. No service account key files. Document the procedure.
- [ ] Supabase, in a US West region: run the migrations, enable PostGIS, and connect through the shared pooler in **session mode** (port 5432). Confirm that the daily job's queries keep the project from pausing.
- [ ] Database size: estimate `grid_cache` growth at the 50-field cap against the 500 MB limit; if it doesn't fit, propose an eviction rule or a lower cap.
- [ ] Frontend deploy on Vercel: connect the repo, set `NEXT_PUBLIC_API_URL`, restrict API CORS to the production origin.
- [ ] Monitoring (free): a free uptime monitor on `/health` (record which one and its terms), job history and logs in the Google Cloud console. No paid APM.
- [ ] Backups: a weekly `pg_dump` with rotation. Choose where it runs and where it is stored within free limits, and ask first if it adds a resource.
- [ ] Runbook in `infra/README.md`: deploy, roll back, rotate secrets, rerun a backfill, lift a spend cap, recover a paused Supabase.
- [ ] Remove the unused `infra/k8s/` placeholder.

## Acceptance criteria

- The public frontend URL loads the dashboard against the production API over HTTPS.
- A field drawn on the public site reaches `done` with nobody keeping the page open.
- The daily job ran successfully at least twice on consecutive days (evidence: job history and new observations).
- No secret appears in git, images or client bundles (grep the built JS for the DB host and keys).
- Billing pages show $0 accrued, and the alert and spend cap are configured. Screenshot or note under Verified.
- Supabase hasn't paused during a 7+ day observation window.

## Out of scope

Autoscaling, multi-region, paid domains (unless approved), CI/CD pipelines (no GitHub Actions).

## Gotchas

- With request-based billing, Cloud Run only allocates CPU while a request is processed. FastAPI `BackgroundTasks` work after the response would stall.
- The spend cap counts gross list price **before** the free tier, so a very low cap can pause the API inside the free allowance. Enforcement isn't instant, and overage is billed. It limits a loss; it doesn't guarantee $0.
- Each backfill holds a Postgres session advisory lock for its whole run. Transaction-mode pooling (port 6543) would break it.
- Outbound data is the tightest free limit. Keep `/grid` compressed and cacheable.
- GitHub Actions can't run the jobs: its terms exclude use as part of a serverless application.
- Never upgrade any account tier to remove a limit without asking.

## Verified

All on 2026-12-27.

**Cloud Run**
- [Pricing](https://cloud.google.com/run/pricing): free per month, per billing account: jobs 240,000 vCPU-s and 450,000 GiB-s; request-based services 180,000 vCPU-s, 360,000 GiB-s and 2 million requests. Jobs are billed for the instance lifetime, 1 minute minimum. The free tier is a discount at Tier 1 prices; `us-west1` is listed.
- [Billing settings](https://docs.cloud.google.com/run/docs/configuring/billing-settings): request-based CPU is only allocated during request processing.
- [Task timeout](https://docs.cloud.google.com/run/docs/configuring/task-timeout): 10 minutes by default, 168 hours maximum.
- [Container contract](https://docs.cloud.google.com/run/docs/container-contract): `linux/amd64`, listening on `0.0.0.0` and the injected `PORT`.
- [`jobs.run`](https://docs.cloud.google.com/run/docs/reference/rest/v2/projects.locations.jobs/run): `POST https://run.googleapis.com/v2/{name}:run` with an access token from the metadata server. No overrides are used.
- [Spend caps](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps): Cloud Run is eligible; one project and one service per cap; gross estimated cost.
- [Free program](https://docs.cloud.google.com/free/docs/free-cloud-features): a credit card or other payment method is required at signup.
- [Scheduler](https://cloud.google.com/scheduler/pricing): 3 free jobs per billing account. [Artifact Registry](https://cloud.google.com/artifact-registry/pricing): 0.5 GB free storage. [Secret Manager](https://cloud.google.com/secret-manager/pricing): 6 active secret versions and 10,000 access operations free a month.

**Supabase**
- [Billing](https://supabase.com/docs/guides/platform/billing-on-supabase): 500 MB database per free project. [Pausing](https://supabase.com/docs/guides/platform/free-project-pausing): low activity over 7 days; the required activity isn't quantified.
- [Connections](https://supabase.com/docs/guides/database/connecting-to-postgres): direct is IPv6 without the add-on; the shared pooler is IPv4, session mode on 5432 and transaction mode on 6543.

**Measured** with the phase 02 pipeline code from a cloud container, tile 20JML, October–December 2026:
- Peak memory 192 MB, both for the pivot (129 ha) and a 2,000 ha circle. This excludes grid rendering and the STAC search.
- About 4 s per scene, so roughly 40 minutes for 563 scenes. The phase 05 end-to-end run took 1.2 h on the dev machine. At 1 vCPU that is about 55–100 backfills a month before the daily job's share. Measure again on Cloud Run.

**Image** smoke test with a 512 MB limit and a local PostGIS: about 147 MB compressed, so three versions fit in the free registry storage. The API answered `/health` as user `surco` on `PORT`, used 80 MB idle and stopped in 1 s. The first build failed to import rasterio because `python:3.12-slim` lacks `libexpat`; the Dockerfile now installs it. That `apt-get` line was not run (Debian's servers are blocked in the build environment; the library was copied in for the test), and the job stopped at the weather request for the same reason. Repeat the build and one real backfill on the dev machine.

**Rejected hosts**
- [Render](https://render.com/docs/free): no card needed, but free services sleep after 15 minutes without inbound traffic and cron jobs have no free plan.
- [Oracle](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm): 2 OCPUs and 12 GB, but idle VMs may be reclaimed (CPU, network and memory all under 20% over 7 days), and a VM with k3s is more to run than this needs.
- [Fly.io](https://docs.fly.io/about/free-plan): $5 of usage a month with a card; past it, the whole month is billed from the first cent.
- [Hugging Face](https://huggingface.co/docs/hub/spaces-overview): creating a Docker Space needs a paid plan.
- Koyeb: 512 MB and 0.1 vCPU, sleeps after 1 hour, no workers. Read from search results only.
- [GitHub Actions terms](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features#actions): see Gotchas.

**Open, to close in the cost review**
- Outbound data: the pricing page says 1 GiB free "within North America", the free program page says 1 GB "from North America". Find out whether responses to visitors in Argentina count as free, and the price if not.
- Vercel Hobby limits, the uptime monitor and its terms.
