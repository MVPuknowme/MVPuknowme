# SKYGRID Domain Operations

## Verify the public origin

Use the approved public HTTPS origin for SKYGRID Emergency Data On-Ramp. A landing page, a repository URL or a passing local test cannot establish the AWS deployment address. For an AWS target, match its hostname or alias to the intended service and region in the deployment records, then check DNS, TLS and the responses below. Keep credentials, query parameters and paths out of the origin.

## Public route check

Set the GitHub Actions repository variable `SKYGRID_ROUTE_CHECK_BASE_URLS` to one origin or a comma-separated list of approved origins. The workflow requires at least one target. An empty value fails the job. Every configured origin must return HTTP 200 with the expected content on all five routes.

| GET path | Expected response |
| --- | --- |
| `/` | HTML |
| `/health.json` | JSON health response |
| `/api/highway/status` | JSON status |
| `/api/highway/postman` | JSON-compatible proof metadata |
| `/api/pay/quote?amount=25` | JSON quote only |

To reproduce the workflow from the repository root, set the same target list in the local environment and run the following in PowerShell.

```powershell
$env:SKYGRID_ROUTE_CHECK_REQUIRE_ALL = 'true'
node scripts/check-skygrid-public-routes.mjs
```

Record the UTC time, commit, origin, response codes and job link. If a host returns a pause page or an error, keep the incident open. A passing alternate host cannot establish recovery of the failed one.

## Related checks

| Command | Explicit origin |
| --- | --- |
| `pnpm run proof:postman` | `SKYGRID_PROOF_BASE_URL`, or the first entry in `SKYGRID_ROUTE_CHECK_BASE_URLS` if unset |
| `pnpm run local:worker:proof` | `SKYGRID_BASE_URL` |
| `pnpm run proof:postman:fallback` or `pnpm run local:worker:fallback` | `SKYGRID_FALLBACK_PROOF_URL` for a separately approved fallback |

Use the local worker only on owner-controlled equipment. See [Local worker start](local-worker-start.md) for approval requirements. The monitor and proof commands do not authorize DNS changes, traffic cutover or deployment.

## Recommended custody model

Use Cloudflare or another reputable registrar for:

- domain purchase and renewal
- DNS control
- DNSSEC
- registrar lock
- account-level MFA
- WHOIS/privacy redaction where available

## Retire stale targets

Remove retired origins from active checks, widgets and outreach. Keep past results with their original timestamps and record the reason for retirement. Confirm the replacement passes the public route check before advertising availability.

## Brand-reservation candidates

Reserve high-priority names where available:

```text
skygridprotocol.com
skygridprotocol.net
skygrid-protocol.com
skygrid-protocol.net
skygridonramp.com
skygrid-emergency.com
skygridresilience.com
skygridcontinuity.com
auraskygrid.com
aura-core.net
```

## Priority order

```text
1. skygridprotocol.com
2. skygrid-protocol.net
3. skygridonramp.com
4. skygridresilience.com
5. auraskygrid.com
```

## Operating rule

Cloudflare/DNS work is brand custody and traffic steering.

The runtime operator manages deployment and service health.

GitHub work is source, proof, checks, and control ledger.

Secrets and full project identifiers belong in a private vault or local secure store, not public GitHub.
