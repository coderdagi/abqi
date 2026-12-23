# CI files — manual apply required

The automation GitHub App cannot write `.github/workflows/*` (403), so
these files live here as the reviewed source of truth. An operator with
repo write access copies them into place:

| Copy from | To |
| --- | --- |
| `docs/ci/ci.yml` | `.github/workflows/ci.yml` (replace existing) |
| `docs/ci/dependabot.yml` | `.github/dependabot.yml` |
| `docs/ci/codeql.yml` | `.github/workflows/codeql.yml` |

Key fixes vs the old CI: triggers on the real default branch `abqi`
(plus pull requests), frozen install, and `server:typecheck` + server
unit tests so `server/` cannot silently break again.
