# ci-gateway

A Cloudflare Worker that answers one question: **is this really a job from my
repository, on `main`, in the `production` environment?** GitHub Actions proves
it with a short-lived OIDC token, and the gateway verifies the signature and the
claims before doing anything for the caller. No long-lived secret is stored in
GitHub.

This is stage 1 of a self-maintaining repository: the trust layer. The model key
(stage 2) stays in Cloudflare and never travels to GitHub.

## Endpoints

| Method | Path       | Purpose                                                        |
| ------ | ---------- | -------------------------------------------------------------- |
| GET    | `/health`  | Liveness probe.                                                 |
| POST   | `/session` | Verify a GitHub OIDC bearer token, return the verified identity. |

`POST /session` returns `200` with the verified claims, `401` when the token is
missing or its signature is bad, and `403` when the signature is good but the
claims do not match this repository, ref, or environment.

## The handshake

1. `.github/workflows/agent.yml` runs in this repo with `id-token: write` and
   asks GitHub for an OIDC token with audience `ci-gateway`.
2. GitHub signs a JWT that says `repository: paumkim/paumkim.github.io`,
   `ref: refs/heads/main`, `environment: production`.
3. The workflow posts it to `/session`.
4. The gateway verifies the RS256 signature against GitHub's published JWKS,
   then checks issuer, audience, expiry, repository, ref, and environment.
5. Only a fully matching token gets a `200`. Anything else is refused, and a
   leaked token is useless: it expires in minutes and is bound to this repo.

## Guardrails

- `REPOSITORY`, `AUDIENCE`, and `ENVIRONMENT` are Worker vars in
  `wrangler.jsonc`; `ref` is pinned to `refs/heads/main` in the handler.
- A pull request from a fork gets a different `ref` and is refused.
- Use a GitHub Environment with required reviewers if the job ever gets access
  to something expensive.
- Keep `.github/workflows/` protected (CODEOWNERS or branch protection) so an
  agent cannot quietly widen its own permissions.

## Deploy

```sh
npm run deploy:gateway
```

Pushes to `main` also deploy it through `.github/workflows/deploy-workers.yml`.
It is served at https://ci-gateway.paumkim.workers.dev.

## Next stages

1. **Done**: OIDC handshake and claim verification.
2. Model proxy: the Worker holds the provider key and forwards requests, so the
   CLI in Actions never sees it.
3. Scheduler: cron or queue on the Worker triggers the Action only when there
   is work.
4. Agent loop: opencode runs on the free runner, opens PRs, tests decide merges.
