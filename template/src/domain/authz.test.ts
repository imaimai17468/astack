import { describe, expect, it } from 'vitest';

import { canEditProject, canManageProject, canReadProject, projectAccess } from '@/domain/authz';

const project = { ownerId: 'alice' };

describe('projectAccess', () => {
  it.each([
    ['持ち主', 'alice', null, 'write'],
    ['書けるメンバー', 'bob', { canEdit: true }, 'write'],
    ['読むだけのメンバー', 'bob', { canEdit: false }, 'read'],
    ['メンバーでない人', 'carol', null, 'none'],
  ] as const)('%s は %s', (_, id, membership, access) => {
    expect(projectAccess({ id }, project, membership)).toBe(access);
  });

  it('読めるのは none 以外、書けるのは write だけ', () => {
    expect([canReadProject('none'), canReadProject('read'), canReadProject('write')]).toEqual([false, true, true]);
    expect([canEditProject('none'), canEditProject('read'), canEditProject('write')]).toEqual([false, false, true]);
  });

  it('管理できるのは持ち主だけ', () => {
    expect(canManageProject({ id: 'alice' }, project)).toBe(true);
    expect(canManageProject({ id: 'bob' }, project)).toBe(false);
  });
});
