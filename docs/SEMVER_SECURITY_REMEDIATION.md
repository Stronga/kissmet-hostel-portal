# Focused semver security remediation

Baseline: `2f56968707c05beaa8c234c3d24990bad5e82f60`. Dedicated branch: `codex/semver-security-remediation`. Review gate only; no merge, deployment, remote migration, fixture creation or V1 acceptance is authorized.

## Advisory and provenance

[GHSA-rfgr-cjwv-66j6 / CVE-2026-137201](https://github.com/advisories/GHSA-rfgr-cjwv-66j6) is a moderate regular-expression denial-of-service advisory in semver range parsing. Affected ranges are `<5.7.3`, `>=6.0.0 <6.3.2` and `>=7.0.0 <7.8.6`; fixed versions are 5.7.3, 6.3.2 and 7.8.6. Publication/review was 15 December 2026 at 21:16:58 UTC. See [captured advisory](review-evidence/semver-security-remediation/advisory.json).

Both frontend workspaces locked semver 6.3.1. It is transitive, through `@vitejs/plugin-react@4.7.0 → @babel/core@7.29.7 → semver`, and `@babel/core → @babel/helper-compilation-targets@7.29.7 → semver`. Both Babel consumers accept `^6.3.1`. Neither frontend directly declares semver. The plugin is in dependencies, so production-only audits also detect the original issue; this report does not dismiss it as excluded development tooling. Backend semver 7.8.6 is already patched; connector has no semver dependency.

The vulnerable lock entries predate PR57. Both complete frontend lockfile Git blobs are identical at the reviewed base `56fcadea7011d77b3154686639381d450c8ef79a`, PR57 candidate `68c45383a9751aa70eabb1eea04e819a111ea89f` and merged main baseline. The lockfiles last changed in `da1afa1c4c974d581907a46b662752f8bd2790a0` on 1 December. [History evidence](review-evidence/semver-security-remediation/dependency-history.json).

Candidate [CI 49464746752](https://github.com/Stronga/kissmet-hostel-portal/actions/runs/49464746752) preceded advisory publication. Main [CI 49748790861](https://github.com/Stronga/kissmet-hostel-portal/actions/runs/49748790861) subsequently failed both frontend audit gates. Classification: existing vulnerable dependency newly reported by the advisory database, not introduced by PR57. Original audit failures remain in the before-audit evidence and historical CI; they are not reclassified as passes.

## Correction and scope

Update only semver 6.3.1 to 6.3.2 in each frontend lockfile, including its tarball URL and integrity. This patch satisfies existing parent ranges. No parent upgrades, manifest changes, overrides, forced audit fixes, audit suppression or CI threshold changes. All other dependency entries remain identical.

Application source, migration files, CI workflows and the accepted atomic registration implementation and 17 maintained regression tests remain unchanged. The original failed registration probe remains preserved. TI-01, the low-severity Promise-compatible test-adapter improvement, remains deferred and is not bundled here.

## Verification and acceptance gates

Machine-readable results are in [bounded evidence](review-evidence/semver-security-remediation/). Clean frontend and connector installations use npm ci; backend regression uses its existing unchanged installed dependency tree, with a fresh backend installation additionally required by candidate CI. Full and production-only audits run separately without changing thresholds. Frontend checks include TypeScript noEmit, project build typechecks and production Vite builds. Full tests cover backend, connector and both frontends, using Node 22.23.5. Results and exact-head CI references are finalized below before handover.

Read-only before/after fingerprints cover applicant KSM-RES-0005, Draft KSM-APP-0006 and every existing booking, payment, receipt and allocation, plus both Worker deployment/version identifiers and all five Pages identifiers. SMS must remain mock. No hardware operation or remote mutation is part of these checks.

Remaining gates: owner review of the exact candidate; separately authorized merge and successful main CI; separately authorized staging deployment safeguards; then separately approved V1 acceptance. Local tests and candidate CI do not establish deployed or live registration acceptance. Production remains untouched.

## Local validation results

- Full backend: 687/687 tests passed, including all 17 atomic-registration regressions.
- Additional isolated local backend clean installation exceeded its 300-second runner limit. Root cause UNKNOWN; recorded as a local installation blocker, not PASS. Existing linked installation was preserved. A successful fresh Linux CI installation is required before handover recommendation.
- Full connector: 349 passed, 20 existing skipped, zero failures (369 total). Physical hardware is not verified.
- Full Resident frontend: 198/198 tests passed.
- Admin first full run: 279/280 passed; the unset-API-URL production build guard failed at 10,049 ms with `STACK_TRACE_ERROR`, without a useful assertion diagnostic. This failure remains recorded, not replaced. The unchanged complete three-test build-guard file subsequently passed 3/3 in isolation. Timing/resource contention is a possible explanation, not an established root cause. No code, test timeout or threshold was changed; exact-head full CI remains required.
- All four workspaces: full and production-only audits have zero vulnerabilities; typechecks pass. Both frontend project typechecks and production builds pass.
- Before/after deployment identifiers, six protected record groups and mock SMS compare equal. Source-integrity evidence proves that only the two semver lock entries change dependency resolution and that accepted registration source/tests and the original probe are untouched.

All local outcomes above are final. Exact-head CI references will be recorded in the draft PR and handover without changing application behavior. No local failure is hidden by the eventual CI outcome.
