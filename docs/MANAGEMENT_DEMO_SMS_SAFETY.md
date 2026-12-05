# Management demonstration: controlled staging SMS

This proposal is separate from the approved Cycle 2A core release at `3a3650e4ead52000d7b8cd77e718078362f21593`. Creating this PR does not authorize merging, deploying, installing secrets or sending SMS. Production remains untouched. All reviewed Worker configuration files retain mocked SMS by default.

## Implementation and safety boundary

The existing Arkesel OTP adapter now requires an exact, normalized recipient match and a valid UTC live-until deadline whenever `APP_ENV=staging`. Missing, invalid, expired or more-than-48-hours-ahead policy fails before any provider HTTP request. The maintenance guard still runs first. A successful HTTP status alone is insufficient: an explicit successful acknowledgement with a message ID and no invalid/mismatched recipient is required. This shared response-validation correction changes no production configuration.

The code supports a secret list, but the approved activation must contain **only one consenting owner-controlled demonstration phone**. Existing synthetic or real Resident contacts must not be added. The policy is checked on every send. It enforces recipient and expiry; it is not a durable message quota. The operator must enforce the proposed maximum of five paid test messages. Do not automatically retry ambiguous timeouts.

OTP generation, hashing and verification remain Kissmet's responsibility. This uses Arkesel SMS V2 transport, not Arkesel's separate OTP product. API keys, OTP values, raw provider responses and full recipient numbers must not appear in evidence or logs. Existing errors remain categorized and the Resident receives a generic delivery failure. No delivery retry loop is added.

## Exact staging configuration after separate approval

| Name | Storage | Value/source |
|---|---|---|
| `ARKESEL_API_KEY` | Worker secret | Owner enters privately from Arkesel; never chat, Git, command arguments or evidence. |
| `STAGING_SMS_ALLOWED_RECIPIENTS` | Worker secret | Exactly one privately supplied consenting test phone, Ghana-normalized `233…`. |
| `ARKESEL_SENDER_ID` | Worker variable | `KISSMET`; owner confirms provider approval. |
| `STAGING_SMS_LIVE_UNTIL` | Worker variable | Explicit approved UTC ISO timestamp ending `Z`, at most 48 hours ahead. |
| `SMS_PROVIDER` | Worker variable | Keep `mock` until the final separately approved activation; then `arkesel`. |
| `APP_ENV` | Existing Worker variable | Preserve `staging`. |

Only `kissmet-hostel-api-staging` in account `9265bd10baf9262f5fa79264e8db2d84` is in scope. Do not override the official Arkesel endpoint or enable development OTP logging. No Access, DNS, production or credential-reset changes are needed.

For private key entry: Cloudflare dashboard → Workers & Pages → **kissmet-hostel-api-staging** → Settings → Variables and Secrets → Add → select **Secret**, enter the exact name and paste the value privately. Repeat for the recipient secret. Installing secrets creates remote configuration changes and must wait for explicit SMS authorization. Do not paste secrets into chat or capture these fields in screenshots. Notify the owner when entry is needed.

## Conditional activation sequence

1. Obtain explicit review approval for this PR's exact head SHA and the controlled staging activation scope. Do not silently include this patch in the core pinned release.
2. Complete core maintenance, backup/restoration rehearsal, migrations and frozen verification with mocked SMS. Complete G7's existing Reception/Resident A/B authorization checks while SMS is mocked; their synthetic phones are intentionally outside the live allowlist.
3. Confirm the owner-confirmed sender approval, sufficient credit and consenting phone are still available. Record only those confirmations, not secret values.
4. Deploy only the approved SMS candidate, preserving the core release's maintenance, database, CORS, schedule and resource settings. Keep provider `mock` while installing the two secrets, sender and bounded deadline. Recheck source/artifact pins and secret **names** only.
5. Switch staging provider to `arkesel` as the final approved activation step. Test only the single approved phone and preserve all normal rate limits. The supported authentication workflow may create expected OTP/session/audit/rate-limit metadata.
6. Confirm handset delivery and correct authenticated demo identity. A provider acknowledgement is not proof of handset delivery. Use the Arkesel dashboard delivery report if needed; no callback/webhook or Access weakening is introduced.
7. Return the provider to `mock` after the authorized window. The deadline fails closed if live mode is left enabled. Any unexpected recipient, business mutation, exposed secret or provider error stops the test; do not broaden the allowlist to work around it.

## Test matrix

| Check | Method / acceptance |
|---|---|
| Provider request and sender | Mocked adapter test asserts official URL, API-key header, normalized recipient and configured sender; no network. |
| Missing/unapproved/expired policy | Mocked tests require failure and zero provider requests. |
| Maintenance | Mocked test requires maintenance rejection and zero provider requests. |
| Malformed provider 2xx/errors | Mocked tests reject incomplete, invalid-number and mismatched-recipient acknowledgements; safe errors contain no credentials/OTP. |
| Correct, incorrect and expired OTP | Existing authentication regressions verify actual application hashing/expiry/rejection logic; do not spend live messages or attack existing accounts to repeat these checks. |
| Actual SMS delivery | Separately authorized single-recipient send; masked timestamp/provider outcome plus owner-confirmed handset receipt. Never record OTP. |
| Registration OTP | New approved DEMO identity only; supported registration, actual delivered code entered privately, correct resulting identity. |
| Login OTP | Same approved DEMO identity; supported login and privately entered new code. |
| Non-allowlisted recipient | Mocked fail-closed assertion, not a live message attempt against an existing Resident. |
| Notification events | Verify approved DEMO in-app document/application/agreement/booking/payment/receipt/allocation events. Do not claim they are SMS. |

The optional transport smoke script requires explicit opt-in and sends a code that is **not** an application login challenge. Prefer actual app OTP flows for end-to-end proof. Bound all live tests together to the explicitly approved paid-message limit; the application safety policy does not impose that aggregate quota.

## Coverage and limitations

Durable Resident portal events are functional after migration 0032. Staff-message/announcement SMS and email providers remain mocked; this patch does not connect them to Arkesel. There is no durable OTP delivery-status webhook, automatic balance monitor or hardware internet-provisioning verification. Use Arkesel's dashboard for balance and delivery confirmation. Native PDF receipts remain future work; the accepted receipt format is branded printable HTML.

Provider documentation: [Arkesel developers](https://developers.arkesel.com/) and [delivery-report guidance](https://arkesel.com/sms-delivery-reports-guide/).
