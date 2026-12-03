import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
const plan=JSON.parse(readFileSync(resolve('release/staging-access-plan.json'),'utf8'));
describe('applied staging Access handover safety',()=>{
 it('preserves the exact four existing root/preview applications and forbids recreation',()=>{
  expect(plan.access_application_operations).toEqual([]);
  expect(plan.existing_access_applications.map((x:{id:string})=>x.id).sort()).toEqual(['9d473d67-f2e4-4115-b2c6-01fac8bc4c65','8f623652-d834-4cbd-a5d3-39fade3d2d5a','bde62707-e47a-4576-9d39-3769282bfd7f','ef8a4e51-529e-4c84-8a94-716038eed806'].sort());
  expect(plan.forbidden_access_operations).toEqual(expect.arrayContaining(['create','update','delete','enable-pages-managed-policy']));
  expect(plan.pages_managed_access_toggle).toContain('DO NOT ENABLE');
 });
 it('contains no executable Access application creation or deletion in release scripts',()=>{
  for(const name of readdirSync('release').filter(x=>x.endsWith('.mjs')))expect(readFileSync(resolve('release',name),'utf8'),name).not.toMatch(/access\/apps|enableAccessPolicy|access\.applications\.(create|delete|update)/);
  expect(plan.production_changes).toEqual([]);
 });
});
