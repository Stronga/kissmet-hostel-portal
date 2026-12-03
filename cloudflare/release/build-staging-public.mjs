import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const output = resolve(here, "generated/staging-www");
await mkdir(output, { recursive: true });
await cp(resolve(root, "www"), output, { recursive: true });
let html = await readFile(resolve(output, "index.html"), "utf8");
html = html.replace('id="apply-now" class="button button-primary" href="/register"', 'id="apply-now" class="button button-primary" href="https://staging-portal.kissmetgroup.org/register"')
  .replace('id="make-enquiry" class="button button-secondary" href="/enquire"', 'id="make-enquiry" class="button button-secondary" href="https://staging-portal.kissmetgroup.org/enquire"');
if (!html.includes('href="https://staging-portal.kissmetgroup.org/register"')) throw new Error("Apply Now destination was not pinned");
await writeFile(resolve(output, "index.html"), html);
await writeFile(resolve(output, "portal-links.js"), `/* Staging-only artifact. No hostname-dependent production fallback. */
(function(){var note=document.getElementById('application-note');if(!note)return;
fetch('https://staging-api.kissmetgroup.org/public/application-availability',{headers:{Accept:'application/json'}}).then(function(r){if(r.status===503){note.hidden=false;note.textContent='Kissmet is temporarily unavailable for scheduled maintenance. Please try again shortly.';return null;}return r.ok?r.json():null;}).then(function(p){var d=p&&p.data;if(d&&d.canStart===false){note.hidden=false;note.textContent=d.note||'Applications are currently closed. You can still make an enquiry.';}}).catch(function(){});})();
`);
console.log(JSON.stringify({ output, project: "kissmet-www-staging", applyNow: "https://staging-portal.kissmetgroup.org/register", remoteChanges: false }));
