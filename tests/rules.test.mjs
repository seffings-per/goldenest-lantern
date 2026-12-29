import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { as, seed, startTestDb } from './helpers.mjs';

let env;
before(async () => { env = await startTestDb(); });
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await seed(env, {
    'workspaces/w1': { createdBy: 'ann', members: ['ann'], memberNames: { ann: 'Ann' }, inviteCode: 'NEW222', codeVersion: 2 },
    'workspaces/w1/trips/t1': { label: 'Trip' },
    'invites/NEW222': { workspaceId: 'w1' },
    'workspaces/full': { members: [...'abcdefghij'], memberNames: {}, inviteCode: 'FULL11', codeVersion: 2 },
    'invites/FULL11': { workspaceId: 'full' },
    'places/p1': { name: 'Cafe' },
  });
});

// Join the way the app does; `changes` overrides or adds to the Lantern update.
function join(uid, wsId, code, changes = {}) {
  const db = as(env, uid);
  const batch = writeBatch(db);
  if (code) batch.set(doc(db, 'workspaces', wsId, 'joins', uid), { code });
  batch.update(doc(db, 'workspaces', wsId), {
    members: arrayUnion(uid), [`memberNames.${uid}`]: uid, ...changes,
  });
  return batch.commit();
}

// ── Strangers are kept out ───────────────────────────────────────────────────

test('signed-out visitor cannot read a Lantern', () =>
  assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'workspaces/w1'))));

test('stranger cannot read a Lantern', () =>
  assertFails(getDoc(doc(as(env, 'stranger'), 'workspaces/w1'))));

test('stranger cannot list Lanterns', () =>
  assertFails(getDocs(collection(as(env, 'stranger'), 'workspaces'))));

test('stranger cannot search Lanterns by code', () =>
  assertFails(getDocs(query(collection(as(env, 'stranger'), 'workspaces'), where('inviteCode', '==', 'NEW222')))));

test('stranger cannot list invite codes', () =>
  assertFails(getDocs(collection(as(env, 'stranger'), 'invites'))));

test('stranger cannot join without a code', () => assertFails(join('stranger', 'w1')));

test('stranger cannot join with a wrong code', () => assertFails(join('stranger', 'w1', 'NOPE99')));

test('stranger cannot join with a replaced code', async () => {
  await seed(env, { 'invites/OLD111': { workspaceId: 'w1' } });
  await assertFails(join('stranger', 'w1', 'OLD111'));
});

test('stranger who saw a code before codes were checked cannot use it', async () => {
  await seed(env, { 'workspaces/old': { members: ['ann'], memberNames: { ann: 'Ann' }, inviteCode: 'OLD111' } });
  await assertFails(join('stranger', 'old', 'OLD111'));
});

test('stranger cannot reuse the code a friend joined with', async () => {
  await assertSucceeds(join('friend', 'w1', 'NEW222'));
  await assertFails(join('stranger', 'w1'));
});

test('joining cannot also change other Lantern details', () =>
  assertFails(join('friend', 'w1', 'NEW222', { createdBy: 'friend' })));

test('joining cannot add a second person', () =>
  assertFails(join('friend', 'w1', 'NEW222', { members: arrayUnion('friend', 'other') })));

test('joining cannot rename another member', () =>
  assertFails(join('friend', 'w1', 'NEW222', { 'memberNames.ann': 'Someone else' })));

test('an 11th person cannot join', () => assertFails(join('friend', 'full', 'FULL11')));

test('stranger cannot make a code for a Lantern', () =>
  assertFails(setDoc(doc(as(env, 'stranger'), 'invites/HACK00'), { workspaceId: 'w1' })));

test('stranger cannot delete a code', () =>
  assertFails(deleteDoc(doc(as(env, 'stranger'), 'invites/NEW222'))));

test('stranger cannot point an existing code at their own Lantern', async () => {
  await seed(env, { 'workspaces/mine': { members: ['stranger'], memberNames: {}, inviteCode: 'NEW222' } });
  await assertFails(setDoc(doc(as(env, 'stranger'), 'invites/NEW222'), { workspaceId: 'mine' }));
});

// ── Members and invited friends get in ───────────────────────────────────────

test('member can read the Lantern and use its trips and ratings', async () => {
  const db = as(env, 'ann');
  await assertSucceeds(getDoc(doc(db, 'workspaces/w1')));
  await assertSucceeds(getDocs(collection(db, 'workspaces/w1/trips')));
  await assertSucceeds(updateDoc(doc(db, 'workspaces/w1/trips/t1'), { label: 'New name' }));
  await assertSucceeds(setDoc(doc(db, 'workspaces/w1/placeViews/p1'), { status: 'loved' }));
});

test('a Lantern that no longer exists reads as missing, not refused', async () => {
  const snap = await assertSucceeds(getDoc(doc(as(env, 'ann'), 'workspaces/gone')));
  assert.equal(snap.exists(), false);
});

test('friend with the right code can look it up, join and read trips', async () => {
  const db = as(env, 'friend');
  const invite = await assertSucceeds(getDoc(doc(db, 'invites/NEW222')));
  assert.equal(invite.data().workspaceId, 'w1');
  await assertSucceeds(join('friend', 'w1', 'NEW222'));
  await assertSucceeds(getDoc(doc(db, 'workspaces/w1/trips/t1')));
});

test('friend can join a Lantern that has no saved member names', async () => {
  await seed(env, {
    'workspaces/w2': { members: ['ann'], inviteCode: 'BARE22', codeVersion: 2 },
    'invites/BARE22': { workspaceId: 'w2' },
  });
  await assertSucceeds(join('friend', 'w2', 'BARE22'));
});

test('member can replace the code', async () => {
  const db = as(env, 'ann');
  const batch = writeBatch(db);
  batch.delete(doc(db, 'invites/NEW222'));
  batch.set(doc(db, 'invites/NEW333'), { workspaceId: 'w1' });
  batch.update(doc(db, 'workspaces/w1'), { inviteCode: 'NEW333' });
  await assertSucceeds(batch.commit());
});

test('new user can create a Lantern with its code', async () => {
  const db = as(env, 'newbie');
  const batch = writeBatch(db);
  batch.set(doc(db, 'workspaces/w3'), { members: ['newbie'], memberNames: { newbie: 'N' }, inviteCode: 'NEWB33' });
  batch.set(doc(db, 'invites/NEWB33'), { workspaceId: 'w3' });
  await assertSucceeds(batch.commit());
});
