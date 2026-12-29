# SentinelX 2.0 MVP and release plan

The first release follows one synthetic payment from ingestion to a persisted risk decision, an alert, and a human-reviewed case. The current dashboard, CSV ingest, network view and case screens provide the starting point. The legacy app provides the compatibility baseline for single predictions, batch predictions and metrics.

## Build order

1. **Integration baseline.** Configure the V2 frontend API origin per environment. Record legacy API contracts and capture reproducible smoke checks. Verify how the current dataset and case records behave across a restart with PostgreSQL.
2. **Payment replay and risk.** Add seeded synthetic payment events with stable IDs. Enforce uniqueness in PostgreSQL and test repeated delivery. Score each payment with versioned rules using only evidence available at its event time. Track fraud labels separately and use them for offline evaluation. Persist the payment, scoring result and any alert atomically.
3. **Analyst workflow.** Connect alert creation to case review, record decisions and timestamps, and test persistence through restart. Reuse the existing Cytoscape view for related accounts. Poll for updates while validating the workflow. Add delivery infrastructure when measured traffic or fan-out warrants it.
4. **Risk model and explanations.** Compare logistic regression and XGBoost on chronological splits. Report PR-AUC, recall at a fixed false-positive rate, and results versus the rule baseline. Add SHAP for a supported, verified model. Add Isolation Forest only if it improves a defined operational metric.
5. **Investigator and operations.** Add a read-only LangGraph workflow with evidence IDs, curated policy retrieval, structured reports, and human approval. Evaluate source coverage and abstention on known scenarios. Add model registry, drift monitoring and replay/failure benchmarks as the pipeline matures. Kafka, Redis, Neo4j, pgvector and AWS each need a measured workload or an explicit learning objective.

## Release sequence

- Start from the existing FraudDetection Git history on a dedicated V2 branch in an integration checkout. Bring over the V2 source selectively. Exclude local dependencies, caches, bundled reference checkouts, generated artifacts and credentials. Keep legacy build and route contracts available during the migration.
- Run a local end-to-end replay and persistence check. Add repeatable migrations, production configuration, explicit CORS origins and authorization for upload, dataset changes, training and case mutations. Replace checked-in legacy credential defaults with deployment-managed secrets and rotate any values currently in use.
- Create a Vercel Preview rooted at `frontend` with `NEXT_PUBLIC_API_BASE_URL` set to a separate Render V2 API. Use an isolated PostgreSQL database and synthetic fixtures. Leave the existing published deployment serving V1 during preview validation.
- Gate promotion on legacy prediction and batch smoke tests, V2 ingest-to-case tests, migration and restart verification, duplicate replay, and browser checks against the preview. Record the previous frontend deployment, API revision and database backup. Roll back app revisions together if necessary and use backward-compatible migrations.

Budget 1–2 weeks part-time for integration and the first local workflow, then 1–2 weeks for persistent case review and release validation. Plan 4–8 additional weeks for measured model improvements, agent evaluation and operations. Existing local tooling can support a $0 incremental development setup. Confirm hosted service and database costs before provisioning.

## Free cloud deployment and AWS integration

- Target a $0 portfolio preview within free-plan limits. Use Vercel Hobby for Next.js, a Render Free web service for FastAPI, and Neon Free for isolated PostgreSQL. Render sleeps after 15 minutes idle and its local filesystem is ephemeral. Render Free Postgres expires after 30 days. Store case state in PostgreSQL and keep replay fixtures reproducible. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Render Free](https://render.com/docs/free) · [Neon pricing](https://neon.com/pricing)
- For the first AWS integration, publish versioned synthetic replay manifests or offline evaluation reports to a private S3 bucket from GitHub Actions using an OIDC role scoped to the repository and artifact prefix. Document setup and teardown. Keep the main demo functional when the AWS lab expires.
- Eligible new AWS accounts can select the Free plan, which offers $100 in starting credits plus up to $100 earned and ends after six months or when credits run out, whichever occurs first. Use it for S3 and an optional short EC2 deployment of the FastAPI container. Check account eligibility and credit usage before creating resources. Export needed artifacts before expiry. [AWS Free Tier](https://aws.amazon.com/free/free-tier-faqs/)
