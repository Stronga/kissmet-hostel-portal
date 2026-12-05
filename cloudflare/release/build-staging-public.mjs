import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
export async function buildStagingPublic(output = resolve(here, 'generated/staging-www')) {
  const source = resolve(here, '../../www');
  const overlaps = [relative(source, resolve(output)), relative(resolve(output), source)];
  if (overlaps.some(p => !p || (p !== '..' && !p.startsWith('..' + sep) && !isAbsolute(p)))) throw new Error('Output must be isolated from production');
  await mkdir(output, { recursive: true });
  await cp(source, output, { recursive: true });
  let html = await readFile(resolve(output, 'index.html'), 'utf8');
  html = html.replace('content="index,follow"', 'content="noindex,nofollow"')
    .replace('href="/register"', 'href="https://staging-portal.kissmetgroup.org/register"')
    .replace('href="/enquire"', 'href="/enquire.html"');
  if (!html.includes('content="noindex,nofollow"') || !html.includes('href="https://staging-portal.kissmetgroup.org/register"')) throw new Error('Staging overrides missing');
  await writeFile(resolve(output, 'index.html'), html);
  await writeFile(resolve(output, 'enquire.html'), await readFile(resolve(here, 'staging-enquiry.html'), 'utf8'));
  await writeFile(resolve(output, 'enquiry.js'), await readFile(resolve(here, 'staging-enquiry.js'), 'utf8'));
  await writeFile(resolve(output, 'enquiry.css'), await readFile(resolve(here, 'staging-enquiry.css'), 'utf8'));
  const headers = (await readFile(resolve(source, '_headers'), 'utf8'))
    .replace("script-src 'none'", "script-src 'self'; connect-src https://staging-api.kissmetgroup.org")
    .replace('Referrer-Policy: strict-origin-when-cross-origin', 'Referrer-Policy: no-referrer');
  await writeFile(resolve(output, '_headers'), headers + '\n  X-Robots-Tag: noindex, nofollow\n');
  await writeFile(resolve(output, 'robots.txt'), 'User-agent: *\nAllow: /\n# Crawlers may fetch pages to observe noindex meta and response headers.\n');
  await writeFile(resolve(output, 'portal-links.js'), `(function(){var note=document.getElementById('application-note');if(!note)return;fetch('https://staging-api.kissmetgroup.org/public/application-availability',{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',headers:{Accept:'application/json'}}).then(function(r){if(r.status===503){note.hidden=false;note.textContent='Kissmet is temporarily unavailable for scheduled maintenance. Please try again shortly.';return null;}return r.ok?r.json():null;}).then(function(p){var d=p&&p.data;if(d&&d.canStart===false){note.hidden=false;note.textContent=d.note||'Applications are currently closed. You can still make an enquiry.';}}).catch(function(){});})();\n`);
  return { output, project: 'kissmet-www-staging', applyNow: 'https://staging-portal.kissmetgroup.org/register', enquiry: '/enquire.html', remoteChanges: false };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) console.log(JSON.stringify(await buildStagingPublic()));
