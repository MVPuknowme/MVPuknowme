# Task: Adopt Aura-Core OpenAI Project Metadata Into GitHub

## Goal

Adopt the Aura-Core OpenAI project CSV into GitHub as a sanitized control ledger for the SKYGRID Emergency Data On-Ramp.

## Imported CSV snapshot

- Name: Default project
- Project ID: `proj_…xS8` masked for public repository safety
- Geography: Global
- Data retention: None
- Members: 0
- Created: Sep 8, 2024
- Monthly spend: 0 USD

## Security boundary

Do **not** publish full OpenAI project IDs, API keys, tokens, wallet secrets, AWS credentials, Stripe secrets, or raw secret exports in public GitHub.

## Execution queue

- [x] Record the original deployment checks in the historical notes below.
- [x] Keep sanitized project metadata in `docs/aura-core-openai-project-adoption.md`.
- [x] Add `.env.example` with variable names only, no real values.
- [x] Add route-health GitHub Action for `/`, `/health.json`, `/api/highway/status`, `/api/highway/postman`, and `/api/pay/quote?amount=25`.
- [ ] Add deployment and security issue templates if repository Issues are enabled later.
- [ ] Decide where full sensitive project metadata should live: private repo, vault, or local-only.
- [ ] Verify the approved public origin and configure `SKYGRID_ROUTE_CHECK_BASE_URLS` in GitHub Actions.
- [x] Keep public routes controlled-pilot/advisory only.

## Historical route checks

The original deployment review found HTTP 404 on the former preview host for `/health.json` and `/api/highway/status`. At that time the former public alias returned HTTP 200 for both paths, `/api/highway/postman` and the quote-only `/api/pay/quote?amount=25` route. Those observations are historical. Use the [current verification procedure](../skygrid-domain-operations.md) before sharing any endpoint.

## Product language

Use **SKYGRID Emergency Data On-Ramp** as the product/system name. AWS, OpenAI project metadata and runtime configuration are implementation details only.
