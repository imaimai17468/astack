import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { ConfigError, parseConfig } from '../src/config.ts';

const FILE = '/app/.atemplate/verify.json';

const fixture = JSON.parse(readFileSync(path.join(import.meta.dirname, '..', 'fixture', 'verify.json'), 'utf8')) as Record<
  string,
  unknown
>;

test('fixture の verify.json を読める', () => {
  const config = parseConfig(fixture, FILE);
  assert.deepEqual(Object.keys(config.users), ['alice', 'bob', 'carol', 'guest']);
  assert.equal(config.matrix.length, 3);
  assert.equal(config.twoUsers[0]?.write.action, 'fill');
  assert.equal(config.twoUsers[0]?.timeoutMs, 15_000);
});

test('storageState は .atemplate の親からの相対で読む', () => {
  const config = parseConfig({ users: { dave: { storageState: '.atemplate/users/dave.json' } } }, FILE);
  assert.deepEqual(config.users.dave, { kind: 'storageState', file: '/app/.atemplate/users/dave.json' });
});

test('1 人だけのシナリオは断る', () => {
  const json = {
    users: { alice: { button: 'A' } },
    twoUsers: [{ id: 'x', path: '/', writers: ['alice'], readers: [], denied: [], write: { role: 'textbox', name: 'T', value: '{value}' } }],
  };
  assert.throws(() => parseConfig(json, FILE), (error: unknown) => error instanceof ConfigError && /2 人以上/.test(error.message));
});

test('users に無い人を断る', () => {
  const json = {
    users: { alice: { button: 'A' } },
    twoUsers: [{ id: 'x', path: '/', writers: ['alice', 'bob'], write: { role: 'textbox', name: 'T', value: 'v' } }],
  };
  assert.throws(() => parseConfig(json, FILE), /bob が users に無い/);
});

test('fill に value が無ければ断る', () => {
  const json = {
    users: { alice: { button: 'A' }, bob: { button: 'B' } },
    twoUsers: [{ id: 'x', path: '/', writers: ['alice', 'bob'], write: { role: 'textbox', name: 'T' } }],
  };
  assert.throws(() => parseConfig(json, FILE), /value が必要/);
});

test('matrix には全ユーザーの期待が必要', () => {
  const json = {
    users: { alice: { button: 'A' }, bob: { button: 'B' } },
    matrix: [{ id: 'x', path: '/', read: { role: 'textbox', name: 'T' }, expect: { alice: 'read' } }],
  };
  assert.throws(() => parseConfig(json, FILE), /bob が無い/);
});

test('write があるのに書ける人がいない matrix を断る', () => {
  const json = {
    users: { alice: { button: 'A' } },
    matrix: [
      { id: 'x', path: '/', read: { role: 'textbox', name: 'T' }, write: { role: 'textbox', name: 'T', value: '{value}' }, expect: { alice: 'read' } },
    ],
  };
  assert.throws(() => parseConfig(json, FILE), /書き込めるユーザーがいない/);
});
