import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import app from '../src/index';
import type { Env } from '../src/types/bindings';
import { all, createSqlJsD1, openMigratedDatabase } from './apply-migrations';
import { resetRateLimitsForTests } from '../src/auth/rate-limit';

const repository = resolve('..');
const scratch = mkdtempSync(join(tmpdir(), 'kissmet-staging-public-'));
function productionSnapshot() {
 const result: Record<string,string> = {};
 function walk(directory:string) { for(const entry of readdirSync(directory,{withFileTypes:true})) { const p=join(directory,entry.name);if(entry.isDirectory())walk(p);else result[p]=createHash('sha256').update(readFileSync(p)).digest('hex'); } }
 walk(join(repository,'www'));return result;
}
const before=productionSnapshot();
execFileSync(process.execPath,['--input-type=module','-e',`const {buildStagingPublic}=await import(${JSON.stringify(pathToFileURL(resolve('release/build-staging-public.mjs')).href)});await buildStagingPublic(${JSON.stringify(scratch)});`]);
const read=(file:string)=>readFileSync(join(scratch,file),'utf8');
afterAll(()=>{if(dirname(scratch)===resolve(tmpdir()) && scratch.startsWith(join(tmpdir(),'kissmet-staging-public-')))rmSync(scratch,{recursive:true,force:true});});

function browserForm(fetcher:typeof fetch, overrides:Record<string,string>={}) {
 const values={name:'Synthetic Visitor',email:'visitor@example.test',phone:'',preferredTerm:'short_term',message:'Please explain short stay availability.',website:'',...overrides};
 let submit: (event:{preventDefault():void})=>Promise<void>;
 const fields={disabled:true};const status={textContent:''};
 const form={hidden:false,reset(){},reportValidity:()=>true,addEventListener(_name:string,handler:typeof submit){submit=handler;}};
 class Data {get(name:string){return values[name as keyof typeof values];}}
 runInNewContext(read('enquiry.js'),{document:{getElementById:(id:string)=>(({ 'enquiry-form':form,'enquiry-fields':fields,'enquiry-status':status } as Record<string,unknown>)[id])},FormData:Data,fetch:fetcher});
 return {form,fields,status,submit:()=>submit({preventDefault(){}})};
}
describe('isolated public staging artifact',()=>{
 it('preserves all production files and production indexing byte for byte',()=>{
  expect(productionSnapshot()).toEqual(before);
  expect(readFileSync(join(repository,'www/index.html'),'utf8')).toContain('content="index,follow"');
  expect(readFileSync(join(repository,'www/_headers'),'utf8')).not.toContain('X-Robots-Tag');
 });
 it('excludes every generated HTML entry from indexing and configures deployable headers',()=>{
  for(const name of readdirSync(scratch).filter(x=>x.endsWith('.html')))expect(read(name)).toContain('content="noindex,nofollow"');
  expect(read('_headers')).toMatch(/\/\*[\s\S]*X-Robots-Tag: noindex, nofollow/);
  expect(read('_headers')).toContain("script-src 'self'; connect-src https://staging-api.kissmetgroup.org");
  expect(read('_headers')).toContain("form-action 'none'");
  expect(read('_headers')).toContain('Referrer-Policy: no-referrer');
  expect(read('robots.txt')).not.toContain('Disallow: /');
  for(const config of ['staging-frozen.wrangler.toml','staging-resume.wrangler.toml'])expect(readFileSync(resolve('release',config),'utf8')).toContain('https://kissmet-www-staging.pages.dev');
 });
 it('pins every navigation, form and API target to staging, including no-JavaScript navigation',()=>{
  const base='https://staging.kissmetgroup.org';
  for(const file of ['index.html','enquire.html']) {
   const html=read(file);
   for(const match of html.matchAll(/(?:href|src|action)="([^"]+)"/g))expect(['https://staging.kissmetgroup.org','https://staging-portal.kissmetgroup.org','https://staging-api.kissmetgroup.org']).toContain(new URL(match[1],base).origin);
  }
  expect(read('index.html')).toContain('href="/enquire.html"');
  expect(read('index.html')).toContain('href="https://staging-portal.kissmetgroup.org/register"');
  expect(read('enquire.html')).toContain('action="https://staging-api.kissmetgroup.org/public/enquiries"');
  expect(read('enquire.html')).toContain('id="enquiry-fields" disabled');
  expect(read('enquire.html')).toContain('name="website" tabindex="-1"');
  for(const file of ['enquiry.js','portal-links.js']) {
   const source=read(file);const urls=[...source.matchAll(/https?:\/\/[^'"\s]+/g)].map(x=>x[0]);expect(urls.length).toBeGreaterThan(0);
   for(const url of urls)expect(new URL(url).origin).toBe('https://staging-api.kissmetgroup.org');
   expect(source).not.toMatch(/localStorage|sessionStorage|console\.|Authorization/);
  }
 });
 it('submits anonymously to the existing endpoint and creates the existing management task without contact audit leakage',async()=>{
  resetRateLimitsForTests();const raw=await openMigratedDatabase();
  const env={DB:createSqlJsD1(raw),APP_ENV:'staging',APP_NAME:'Synthetic',ADMIN_ALLOWED_ORIGINS:'https://staging.kissmetgroup.org,https://kissmet-www-staging.pages.dev'} as Env;
  const calls:RequestInit[]=[];
  const browser=browserForm(async (url,init)=>{expect(url).toBe('https://staging-api.kissmetgroup.org/public/enquiries');calls.push(init!);const response=await app.fetch(new Request(String(url),{...init,headers:{...init?.headers,Origin:'https://staging.kissmetgroup.org'}}),env);expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://staging.kissmetgroup.org');return response;});
  expect(browser.fields.disabled).toBe(false);await browser.submit();
  expect(calls).toHaveLength(1);expect(calls[0]).toMatchObject({method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
  expect(calls[0].headers).not.toHaveProperty('Authorization');expect(browser.status.textContent).toContain('KSM-ENQ-');expect(browser.form.hidden).toBe(true);
  expect(all(raw,'SELECT id FROM accommodation_enquiries')).toHaveLength(1);
  expect(all(raw,"SELECT id FROM staff_tasks WHERE category='enquiry'")).toHaveLength(1);
  expect(JSON.stringify(all(raw,'SELECT metadata_json FROM audit_logs'))).not.toContain('visitor@example.test');raw.close();
 });
 it('keeps honeypot suppression and validation in the existing backend',async()=>{
  resetRateLimitsForTests();const raw=await openMigratedDatabase();const env={DB:createSqlJsD1(raw),APP_ENV:'local'} as Env;
  const transport:typeof fetch=async(url,init)=>app.fetch(new Request(String(url),init),env);
  const bot=browserForm(transport,{website:'spam.invalid'});await bot.submit();expect(bot.status.textContent).toContain('received');
  const invalid=browserForm(transport,{name:'1',message:'short'});await invalid.submit();expect(invalid.form.hidden).toBe(false);
  expect(all(raw,'SELECT id FROM accommodation_enquiries')).toHaveLength(0);expect(all(raw,'SELECT id FROM staff_tasks')).toHaveLength(0);raw.close();
 });
 it('handles maintenance and rate limiting without exposing response bodies or submitted details',async()=>{
  for(const code of [429,503]){const browser=browserForm(async()=>new Response('sensitive internal response',{status:code}));await browser.submit();expect(browser.status.textContent).not.toContain('sensitive');expect(browser.form.hidden).toBe(false);expect(browser.fields.disabled).toBe(false);}
 });
});
