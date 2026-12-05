# Staging payment-instruction preflight correction

## Confirmed demonstration blocker

During the authorized staging demonstration preparation, Admin Settings attempted `PUT /admin/payment-instructions/cash` and the browser reported **Failed to fetch**. The release operator's actual OPTIONS probe from the exact Admin Pages root origin returned HTTP 204 with the correct exact `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true`, but `Access-Control-Allow-Methods` was `GET,POST,PATCH,OPTIONS`. The missing PUT permission prevents the browser from issuing the supported authenticated request. The middleware source independently confirms that hardcoded method list.

The operator immediately re-froze staging (maintenance control active1, generation7) and left SMS mocked. No successful payment-instruction save has been confirmed. Three already approved synthetic records exist and must be preserved: DEMO-SINGLE room type, DEMO-R1 room (id5), and DEMO-B1 bed. Do not restore an older backup or recreate these records to address this browser defect.

## Narrow implementation

Only when `APP_ENV=staging`, add PUT to the existing CORS method list. Exact origin allowlisting, credential handling, request-header restrictions, authentication, staff permissions, validation and maintenance guards remain unchanged. No wildcard/reflected origins, DELETE permission, new endpoints, Access/DNS change, configuration value change or secret change is introduced. Production and local method lists retain their existing behavior exactly. The approved SMS safety implementation is untouched.

Regression tests exercise actual OPTIONS requests for the payment-instruction path: an exact trusted staging origin receives PUT permission with existing credential/header restrictions; an untrusted origin receives no CORS permissions; production/local retain their existing method contract. Tests do not submit payment instructions or alter business data.

## Review and verification gates

This separate draft PR is prepared for review only. Its creation does not authorize merging, reopening, deploying or sending SMS. Main remains the approved PR52 merge until the owner explicitly approves the new exact PR head and deployment scope.

Before any later authorized deployment: require the focused regressions, full backend suite, typecheck and all four PR CI jobs to pass. Preserve the exact staging resource identities, current Pages origin additions, maintenance settings and private Worker secrets. While frozen, repeat the read-only trusted/untrusted OPTIONS checks against the deployed correction. Only after the owner-authorized reopening checkpoint, verify the actual cash instruction save through the supported Admin workflow and confirm a single expected instruction record. Preserve all existing records and audit evidence. No application behavior should be changed solely to force a verification result.
