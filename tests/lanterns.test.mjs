import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createLantern, genCode, joinLantern, replaceCode } from '../src/lib/lanterns.js';
import { as, peek, seed, startTestDb } from './helpers.mjs';

const CODE = /^[A-Z0-9]{6}$/;

let env;
before(async () => { env = await startTestDb(); });
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await seed(env, {
    'workspaces/w1': { createdBy: 'ann', members: ['ann', 'bo'], memberNames: { ann: 'Ann', bo: 'Bo' }, inviteCode: 'NEW222', codeVersion: 2 },
    'invites/NEW222': { workspaceId: 'w1' },
    // Made before codes were checked: no invite record, no codeVersion
    'workspaces/old': { createdBy: 'ann', members: ['ann', 'bo'], memberNames: { ann: 'Ann', bo: 'Bo' }, inviteCode: 'OLD111' },
    'workspaces/full': { members: [...'abcdefghij'], memberNames: {}, inviteCode: 'FULL11', codeVersion: 2 },
    'invites/FULL11': { workspaceId: 'full' },
  });
});

test('codes are always 6 letters and numbers', () => {
  for (let i = 0; i < 1000; i++) assert.match(genCode(), CODE);
});

test('creating a Lantern saves its code and adds it to the profile', async () => {
  const id = await createLantern(as(env, 'newbie'), 'newbie', 'Newbie');
  const lantern = await peek(env, `workspaces/${id}`);
  assert.deepEqual(lantern.members, ['newbie']);
  assert.deepEqual(lantern.memberNames, { newbie: 'Newbie' });
  assert.equal(lantern.createdBy, 'newbie');
  assert.equal(lantern.codeVersion, 2);
  assert.match(lantern.inviteCode, CODE);
  assert.deepEqual(await peek(env, `invites/${lantern.inviteCode}`), { workspaceId: id });
  assert.deepEqual((await peek(env, 'userProfiles/newbie')).workspaceIds, [id]);
});

test('joining accepts a code typed in lower case with spaces', async () => {
  assert.equal(await joinLantern(as(env, 'cy'), 'cy', 'Cy', ' new222 '), 'w1');
  const lantern = await peek(env, 'workspaces/w1');
  assert.deepEqual(lantern.members, ['ann', 'bo', 'cy']);
  assert.deepEqual(lantern.memberNames, { ann: 'Ann', bo: 'Bo', cy: 'Cy' });
  assert.deepEqual((await peek(env, 'userProfiles/cy')).workspaceIds, ['w1']);
});

test('joining again keeps one entry for that person', async () => {
  await joinLantern(as(env, 'cy'), 'cy', 'Cy', 'NEW222');
  await joinLantern(as(env, 'cy'), 'cy', 'Cy', 'NEW222');
  assert.deepEqual((await peek(env, 'workspaces/w1')).members, ['ann', 'bo', 'cy']);
});

test('joining a second Lantern keeps the first', async () => {
  const db = as(env, 'cy');
  const own = await createLantern(db, 'cy', 'Cy');
  await joinLantern(db, 'cy', 'Cy', 'NEW222');
  assert.deepEqual((await peek(env, 'userProfiles/cy')).workspaceIds, [own, 'w1']);
});

for (const code of ['NOPE99', 'a/b', '..', '']) {
  test(`joining with "${code}" says the code is invalid`, () =>
    assert.rejects(joinLantern(as(env, 'cy'), 'cy', 'Cy', code),
      { message: 'Invalid invite code. Check with your lantern partner.' }));
}

test('joining a full Lantern says it may be full', () =>
  assert.rejects(joinLantern(as(env, 'cy'), 'cy', 'Cy', 'FULL11'),
    { message: 'Could not join. This lantern may be full (10 members maximum).' }));

test('replacing a code stops the old one and starts the new one', async () => {
  const code = await replaceCode(as(env, 'ann'), 'w1');
  assert.match(code, CODE);
  assert.notEqual(code, 'NEW222');
  assert.equal((await peek(env, 'workspaces/w1')).inviteCode, code);
  await assert.rejects(joinLantern(as(env, 'cy'), 'cy', 'Cy', 'NEW222'), /Invalid invite code/);
  assert.equal(await joinLantern(as(env, 'cy'), 'cy', 'Cy', code), 'w1');
});

test('two members renewing an old code together end up with one working code', async () => {
  const [a, b] = await Promise.all([
    replaceCode(as(env, 'ann'), 'old', { onlyIfOld: true }),
    replaceCode(as(env, 'bo'), 'old', { onlyIfOld: true }),
  ]);
  assert.equal(a, b);
  assert.notEqual(a, 'OLD111');
  const lantern = await peek(env, 'workspaces/old');
  assert.equal(lantern.inviteCode, a);
  assert.equal(lantern.codeVersion, 2);
  assert.deepEqual(lantern.members, ['ann', 'bo']);
  assert.equal(await joinLantern(as(env, 'cy'), 'cy', 'Cy', a), 'old');
});

test('a stranger claiming an old code first cannot stop it being replaced', async () => {
  await seed(env, {
    'workspaces/theirs': { members: ['stranger'], memberNames: {}, inviteCode: 'OLD111' },
    'invites/OLD111': { workspaceId: 'theirs' },
  });
  const code = await replaceCode(as(env, 'ann'), 'old', { onlyIfOld: true });
  assert.notEqual(code, 'OLD111');
  assert.equal(await joinLantern(as(env, 'cy'), 'cy', 'Cy', code), 'old');
});

test('renewing only old codes leaves a current code alone', async () => {
  assert.equal(await replaceCode(as(env, 'ann'), 'w1', { onlyIfOld: true }), 'NEW222');
  assert.equal((await peek(env, 'workspaces/w1')).inviteCode, 'NEW222');
});
