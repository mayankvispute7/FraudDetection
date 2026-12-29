# SentinelX V2 deployment

The integration branch adds V2 under `v2/` in the FraudDetection repository. Use separate services linked to the `sentinelx-v2` branch for the first public release. The existing V1 configuration stays at the repository root.

## Set up Neon Free

1. Create a Neon Free project for SentinelX V2. Choose a region near the Render service.
2. Copy the direct PostgreSQL connection URL for the new database. Keep its TLS parameters, including `sslmode=require`. The backend accepts Neon's plain `postgresql://` URL and uses psycopg.
3. Add the full URL to Render as the secret `DATABASE_URL`. Use a separate disposable PostgreSQL database if running integration tests locally. Render's startup command applies the V2 migrations.

## Set up Render and Vercel

| Platform | Setting | Value |
|---|---|---|
| Render | Repository and branch | `mayankvispute7/FraudDetection`, `sentinelx-v2` |
| Render | Service type, plan and root | Python Web Service, Free, `v2/backend` |
| Render | Build command | `python -m pip install -r requirements.txt` |
| Render | Start command | `python -m alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| Render | Health check path | `/` |
| Render | Auto-deploy | After CI Checks Pass |
| Vercel | Project and root | New project on Hobby, Next.js, `v2/frontend` |
| Vercel | Production branch | `sentinelx-v2` |

Set these deployment variables in the provider dashboards.

| Platform | Variable | Value |
|---|---|---|
| Render | `PYTHON_VERSION` | `3.13.7` |
| Render | `DATABASE_URL` | Neon connection URL |
| Render | `PUBLIC_PREVIEW` | `true` |
| Render | `DEMO_MODE` | `true` for the synthetic demo |
| Render | `OPERATOR_TOKEN` | A strong generated secret, such as the output of `python -c "import secrets; print(secrets.token_urlsafe(32))"` |
| Render | `CORS_ORIGINS` | Origins for clients that call Render directly, comma-separated, with no trailing slash |
| Vercel | `NEXT_PUBLIC_API_BASE_URL` | The V2 Render HTTPS origin, set for Preview and Production as needed |

`OPERATOR_TOKEN` and `DATABASE_URL` belong only in Render. Enter the operator token into Payment Replay when running or reviewing a simulation. Public viewers can read recent synthetic results. Use synthetic notes because reviewed cases are publicly readable. Vercel serves the dashboard's API path on the same origin and forwards it to Render using `NEXT_PUBLIC_API_BASE_URL`. New Vercel preview domains therefore do not need a Render CORS entry. Redeploy after changing the frontend API URL because Next.js reads it at build time.

Open Payment Replay, submit seed 42 twice, confirm the first run creates eight payments and three cases and the second creates none, then review one case. Restart the API and check that the review remains. Run a V1 smoke check before promoting links or routing real visitors to V2.

For dataset analysis, open **Data Explorer → Upload transaction CSV**. Use the downloadable PaySim template and the Render operator token. Uploading activates the file for Transactions, Network, and Investigations. The hosted workspace uses shared datasets, so use synthetic or anonymized rows. Use the exact value from `nameOrig` or `nameDest` when entering an account ID, or open an account directly from the transaction table.

- [Neon connection strings](https://neon.com/docs/connect/connect-from-any-app)
- [Render auto-deploy](https://render.com/docs/deploys)
- [Vercel monorepo root directories](https://vercel.com/docs/monorepos)

## Optional AWS S3 integration

The manual GitHub workflow publishes a synthetic JSON manifest tagged with the Git commit and workflow run. You can generate it locally from the backend directory with `python -m scripts.export_replay --seed 42`.

1. Confirm AWS Free Plan eligibility and available credits. Create a private S3 bucket with Block Public Access enabled. Configure an expiration rule for the replay prefix if you want the lab artifacts removed automatically.
2. In IAM, configure the GitHub Actions OIDC provider at `https://token.actions.githubusercontent.com` with audience `sts.amazonaws.com`. Create a role whose trust conditions use that audience and the exact subject `repo:mayankvispute7/FraudDetection:ref:refs/heads/sentinelx-v2`.
3. Grant the role `s3:PutObject` on `arn:aws:s3:::YOUR_BUCKET/sentinelx/replays/*`. Put the role ARN, bucket name, and region into GitHub Actions repository variables `SENTINELX_AWS_ROLE_ARN`, `SENTINELX_S3_BUCKET`, and `SENTINELX_AWS_REGION`.
4. Register the workflow on the GitHub default branch before using manual dispatch, then select `sentinelx-v2` when running **Publish SentinelX synthetic replay to S3**. Verify the object from the S3 console.

- [AWS Free Plan](https://aws.amazon.com/free/free-tier-faqs/)
- [GitHub Actions OIDC on AWS](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)
