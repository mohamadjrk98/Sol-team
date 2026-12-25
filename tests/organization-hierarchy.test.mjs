import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boardRolePriority, sortBoardMembers, groupBoardMembers } from '../lib/organization-hierarchy.ts';

test('board precedence is determined by role, not legacy position_rank or name', () => {
  const roles = ['المسؤول المالي','أمين السر','نائب رئيس مجلس الإدارة','مسؤول التقييم و المتابعة','المنسق العام','رئيس مجلس الإدارة','مسؤول موارد بشرية'];
  const original = roles.map((role,i) => ({role,position_rank:i,full_name:String(i)}));
  const result = sortBoardMembers(original);
  assert.deepEqual(result.map(v=>v.role), ['رئيس مجلس الإدارة','نائب رئيس مجلس الإدارة','أمين السر','المسؤول المالي','المنسق العام','مسؤول موارد بشرية','مسؤول التقييم و المتابعة']);
  assert.deepEqual(original.map(v=>v.role), roles);
});
test('normalizes spelling, Arabic marks, spacing, and English titles without guessing unknown roles', () => {
  assert.equal(boardRolePriority('رَئيس  مجلس الادارة'), 0);
  assert.equal(boardRolePriority('Vice Chair'), 1);
  assert.equal(boardRolePriority('مسؤول التقييم والمتابعة'), boardRolePriority('مسؤول التقييم و المتابعة'));
  assert.equal(boardRolePriority('مسؤول الموارد البشرية'), 5);
  assert.equal(boardRolePriority('عضو مجلس الإدارة'), 8);
});
test('groups populated tiers in reading order; each member appears exactly once', () => {
  const members = ['المسؤول المالي','رئيس مجلس الإدارة','المنسق العام','مسؤول موارد بشرية','عضو مجلس الإدارة','أمين السر'].map((role,i)=>({role,position_rank:i,full_name:String(i)}));
  const groups = groupBoardMembers(members);
  assert.deepEqual(groups.map(x=>x.id),['chair','governance','coordination','operations','other']);
  assert.equal(new Set(groups.flatMap(x=>x.members)).size,members.length);
  assert.deepEqual(groups[1].members.map(x=>x.role),['أمين السر','المسؤول المالي']);
});
test('equal and unspecified roles use existing rank and name, not input order',()=>{
  const equal=[{role:'عضو مجلس الإدارة',position_rank:20,full_name:'B'},{role:'عضو مجلس الإدارة',position_rank:10,full_name:'Z'},{role:'عضو مجلس الإدارة',position_rank:10,full_name:'A'}];
  assert.deepEqual(sortBoardMembers(equal).map(x=>x.full_name),['A','Z','B']);
});
