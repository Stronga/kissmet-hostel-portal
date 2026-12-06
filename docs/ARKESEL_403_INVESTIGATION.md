# Arkesel HTTP 403 — immediate investigation

> CLOSEOUT (6 December 2026): Presentation complete; renewed portal-only window closed and mock independently verified. Zero OTP requests observed during that window. Earlier successful handset tests and separate helper failures remain preserved. See [post-demonstration review](POST_DEMONSTRATION_BACKLOG.md). No further send or helper investigation is authorized.

> OWNER UPDATE (6 December 2026): Actual portal registration/login live delivery is accepted as demonstrated. The temporary local helper's HTTP403 is a separate unresolved issue, now deferred by explicit owner instruction. Do not modify the working portal integration to resolve that helper. The owner has authorized a new staging-only, portal-only window of up to five additional operator-controlled messages, one privately confirmed consenting test phone, maximum 24 hours, KISSMET, no automatic retries and prompt mock fallback. This supersedes the unapproved two-message proposal below. Activation remains subject to fresh configuration, recipient, expiry and budget checks; this note is not evidence that activation has occurred. Accepted accommodation/payment/receipt/allocation records must remain unchanged.

6 December 2026. Investigation only: no SMS sends/retries, activation, key changes, gateway changes, deployments, migrations or business-record changes are authorized by this document. Preserve the accepted demonstration milestone, current source `56fcadea7011d77b3154686639381d450c8ef79a`, mock SMS and inactive hardware integration.

## Verified comparison

| Property | Successful registration/login | Failed direct tests |
|---|---|---|
| Destination | `https://sms.arkesel.com/api/v2/sms/send` | Same exact URL |
| HTTP method | POST | POST |
| Authentication | Raw key in `api-key` header; no Bearer prefix | Same header construction; no Bearer prefix |
| Content type | application/json | application/json |
| Payload fields | sender, message, recipients array | Same three fields |
| Sender | KISSMET | KISSMET |
| Phone format | Ghana-normalized `233` + nine national digits | Approved second recipient normalized to that same format |
| Message | Real application OTP text | Plain delivery-test text, no OTP |
| Key source | Bound staging Worker secret, trimmed | Owner-entered private form value, trimmed |
| Runtime | Cloudflare Worker fetch; ten-second timeout | Local Python urllib; fifteen-second timeout, redirects blocked |
| Network origin | Worker outbound network | Owner computer's outbound network/proxy |
| Recipient | Owner's then-new synthetic Resident identity | Different approved consenting Ghana recipient |
| Result | Owner completed registration and login using the instructed new handset SMS codes; successful adapter acknowledgement required | First HTTPError, status/body not retained; second HTTP403, no acknowledgement or response body retained |

Owner reports the **same API key** was used in both paths. This is an owner-confirmed fact, not a cryptographically verified equality check. No key values or fingerprints were retained, so hidden characters, pasted quoting, key type/account association or subsequent provider changes cannot be retrospectively established. Do not retrieve/expose the bound secret to compare it. Do not infer a new code defect, bad phone, wrong key or insufficient balance from HTTP403 alone.

The second form's persisted HTTP403 comes from the outbound urllib exception handler, not the form's separate Host/Origin/nonce HTTP403 guard. Thus the recorded second failure occurred during the upstream request. It does not establish whether the rejection originated from Arkesel's application, provider edge, or an intermediary. Response content type/body and provider request ID were not retained. That diagnostic limitation remains explicit; no request will be replayed to recover them.

## Official contract and interpretation

The [official API reference](https://developers.arkesel.com/) documents SMS V2 POST `/api/v2/sms/send`, header-based authentication, and the GET balance-details endpoint. Kissmet uses SMS V2 transport; it generates/verifies its own OTP and does not use Arkesel's separate OTP API.

Arkesel's [SMS V2 status guidance](https://arkesel.com/bulk-sms-api-developers-ghana/) maps HTTP401 to authentication failure, HTTP402 to insufficient balance, HTTP403 to inactive gateway and HTTP422 to validation failure. **Inactive gateway is the primary documented lead, not an established account diagnosis**, because the actual 403 body is unavailable. The [official developer guidance](https://arkesel.com/developer-api/) also describes separate API keys with permissions/rate limits. Verify those settings rather than widening them speculatively.

A prior unauthenticated GET to the official balance-details endpoint returned HTTP401 JSON with a diagnostic User-Agent. This proves only that this read-only request reached a JSON API response. It does not validate the owner's key, SMS permissions, sender, account balance or gateway, and cannot rule out POST-specific/network restrictions.

## Private dashboard checks — pending owner sign-in

The observed provider root redirected to `https://account.arkesel.com/login`. The private browser is open there. The owner must sign in privately; never paste passwords, keys, OTPs or session material into chat. Do not generate/rotate/revoke keys or edit provider settings during inspection.

1. Dashboard/account status: confirm the intended account, active SMS gateway/service and usable SMS credits. Record only status and whether credit is sufficient for two messages; distinguish SMS credits from separate main/OTP-product balance.
2. SMS API: keep key values concealed. Confirm that the same existing key is active, belongs to this account, permits SMS V2 sends and has not expired or reached its usage/rate limit. Record Main/sub-key classification and visible restriction statuses only. Check network/IP restrictions **if the dashboard actually exposes them**; do not assume such a setting exists or disable it.
3. Sender ID Management: inspect existing KISSMET approval/status and any gateway/country restrictions. Do not submit a duplicate sender ID or change it.
4. Provider logs/history: compare successful sends around 5 December 14:56–15:06 UTC with failed direct attempts at approximately 20:20 and 20:48 UTC. Confirm whether both failed requests reached this account and retain only sanitized status/reason/request identifiers. Do not export full recipient lists, keys, OTP/message bodies or unrelated resident history. No event does not prove that a send was accepted or delivered.
5. If the account UI does not expose the needed gateway/rejection detail, prepare a sanitized provider support question for owner review. Do not send it without explicit instruction. Include timestamps, endpoint, sender and HTTP403; exclude credentials and full recipient numbers.

Confirmed conclusions and any required corrective action must be recorded before renewed activation. A provider configuration correction needs explicit owner approval; a necessary application SMS code correction needs its own tested, reviewable PR and deployment approval.

## Renewed controlled demonstration — proposal, NOT AUTHORIZED

After identifying/correcting the cause, request one new window with **two messages total**: one registration OTP and one login OTP for the same newly created synthetic test identity. Use only the previously approved second consenting Ghana recipient **after a fresh private count-only check confirms it is not associated with a preexisting Resident**. If already registered, stop and agree a different consenting test recipient/identity; do not reset credentials or reuse protected resident records to force a demonstration.

Proposed activation: 15 minutes, KISSMET, an exact single-recipient allowlist, two operator-controlled requests, no resend/automatic retry. This is a renewed budget requiring explicit approval, not an extension of the closed five-attempt window. State the precise UTC deadline at approval time and keep the previous failed attempts/history intact.

Verification: record provider success acknowledgement/message identifier without message contents; owner/recipient privately confirms receipt and visible KISSMET sender, then enters the newest code through normal registration/login. Codes never enter chat/evidence. Provider acknowledgement alone is not handset-delivery proof. Keep each send reserved in the operator ledger before the supported UI action.

Fallback: mock remains default until approval. Arm return-to-mock using the **current accepted Worker artifact**, not the superseded PR53/54 bundle. Restore and verify mock immediately on any failed/uncertain attempt, completion, two-request limit or expiry, whichever comes first. Code recipient/deadline guards must fail closed; the two-message quota is operator controlled and must not be falsely described as a durable code-enforced quota. Preserve exact CORS, maintenance, database, schedules, secrets and accepted financial/allocation records. No existing Resident recipients, hardware activation or production operations.

## Parallel handover

The accepted [final walkthrough](MANAGEMENT_DEMO_FINAL_READINESS.md), sanitized financial/allocation reconciliation, actual downloaded synthetic receipt and owner-local account handover remain complete. PR56 contains documentation only and stays draft; no accepted implementation is changed by this investigation. Authentication secrets and full phone numbers remain outside the repository.
