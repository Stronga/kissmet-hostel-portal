import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {Hono} from 'hono';
import {corsMiddleware} from '../src/middleware/cors.middleware';
import app from '../src/index';
import type {Env} from '../src/types/bindings';
import {openMigratedDatabase,createSqlJsD1} from './apply-migrations';
const proof=JSON.parse(readFileSync(resolve('../docs/review-evidence/cycle2a/staging-exact-cors-proposal.json'),'utf8'));
const inventory=JSON.parse(readFileSync(resolve('../docs/review-evidence/cycle2a/cors-pages-inventory.json'),'utf8'));
const configs=['staging-maintenance.wrangler.toml','staging-frozen.wrangler.toml','staging-resume.wrangler.toml'];
function configured(name:string){const text=readFileSync(resolve('release',name),'utf8');expect(text).toContain('APP_ENV = "staging"');return text.match(/^ADMIN_ALLOWED_ORIGINS = "([^"]+)"/m)![1];}
const probe=new Hono<{Bindings:Env}>();probe.use('*',corsMiddleware);probe.get('/probe',c=>c.json({receivedCookie:Boolean(c.req.header('Cookie')),receivedAuthorization:Boolean(c.req.header('Authorization'))}));
describe('staging-only exact Pages CORS proposals',()=>{
 it('derives separate Admin and Resident origins from every retained deployment and actual alias',()=>{
  for(const [role,project] of [['admin','kissmet-admin-staging'],['resident','kissmet-portal-staging']]){
   const item=inventory.projects[project];const urls=new Set(item.domains.map((x:string)=>'https://'+x));
   for(const deployment of item.deployments)for(const url of [deployment.url,...(deployment.aliases||[])])urls.add(new URL(url).origin);
   expect(proof.roles[role]).toEqual([...urls].sort());
  }
  expect(proof.roles.resident).toContain('https://kissmet-portal-staging.pages.dev');
  expect(proof.roles.resident).toContain('https://staging-portal.kissmetgroup.org');
  expect(proof.roles.resident).not.toContain('https://47de7baa.kissmet-admin-staging.pages.dev');
  expect(createHash('sha256').update(readFileSync('wrangler.toml','utf8').replace(/\r\n/g,'\n')).digest('hex')).toBe(proof.canonical_wrangler_sha256);
 });
 for(const name of configs)it(`${name}: allows exact inventoried origins with credentialed preflight and actual responses`,async()=>{
  const origins=configured(name).split(',');expect(origins).not.toContain('*');
  const env={APP_ENV:'staging',ADMIN_ALLOWED_ORIGINS:origins.join(',')} as Env;
  for(const origin of [...proof.roles.admin,...proof.roles.resident]){
   expect(origins).toContain(origin);
   const preflight=await probe.fetch(new Request('https://staging-api.kissmetgroup.org/probe',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization,content-type'}}),env);
   expect(preflight.status).toBe(204);expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(origin);expect(preflight.headers.get('Access-Control-Allow-Credentials')).toBe('true');expect(preflight.headers.get('Access-Control-Allow-Headers')?.toLowerCase()).toContain('authorization');expect(preflight.headers.get('Vary')).toContain('Origin');
   const actual=await probe.fetch(new Request('https://staging-api.kissmetgroup.org/probe',{headers:{Origin:origin,Cookie:'synthetic=1',Authorization:'Bearer synthetic'}}),env);
   expect(actual.headers.get('Access-Control-Allow-Origin')).toBe(origin);expect(actual.headers.get('Access-Control-Allow-Credentials')).toBe('true');expect(await actual.json()).toEqual({receivedCookie:true,receivedAuthorization:true});
  }
 });
 it('does not reflect arbitrary, unretained, lookalike, null or insecure origins',async()=>{
  const env={APP_ENV:'staging',ADMIN_ALLOWED_ORIGINS:configured(configs[2])} as Env;
  for(const origin of ['https://attacker.invalid','https://kissmet-portal-staging.pages.dev.attacker.invalid','https://newhash.kissmet-portal-staging.pages.dev','https://main.kissmet-portal-staging.pages.dev','http://kissmet-portal-staging.pages.dev','null'])for(const method of ['GET','OPTIONS']){
   const response=await probe.fetch(new Request('https://staging-api.kissmetgroup.org/probe',{method,headers:{Origin:origin}}),env);
   expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();expect(response.headers.get('Access-Control-Allow-Credentials')).toBeNull();
  }
 });
 it('permits institution loading after resume without granting application authentication',async()=>{
  const raw=await openMigratedDatabase();const env={APP_ENV:'staging',DB:createSqlJsD1(raw),ADMIN_ALLOWED_ORIGINS:configured(configs[2]),MAINTENANCE_MODE:'0'} as Env;
  for(const origin of proof.roles.resident){
   const response=await app.fetch(new Request('https://staging-api.kissmetgroup.org/public/institutions',{headers:{Origin:origin}}),env);
   expect(response.status).toBe(200);expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
   const protectedResponse=await app.fetch(new Request('https://staging-api.kissmetgroup.org/resident/me',{headers:{Origin:origin}}),env);expect(protectedResponse.status).toBe(401);expect(protectedResponse.headers.get('Access-Control-Allow-Origin')).toBe(origin);
  }
  raw.close();
 });
});
