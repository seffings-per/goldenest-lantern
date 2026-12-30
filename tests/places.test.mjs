import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, deleteField, doc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { canChangePlace, createPlace, getCaretaker, removePlace, savePlace } from '../src/lib/placeStore.js';
import { as, peek, seed, startTestDb } from './helpers.mjs';

// ann is in "home", which looks after older places. cy is in "other".
let env;
before(async () => { env = await startTestDb(); });
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await seed(env, {
    'workspaces/home': { members: ['ann', 'bo'], memberNames: {} },
    'workspaces/other': { members: ['cy'], memberNames: {} },
    'settings/places': { caretaker: 'home' },
    'places/old': { name: 'Old cafe' },
    'places/ours': { name: 'Our cafe', addedBy: 'home' },
    'places/theirs': { name: 'Their cafe', addedBy: 'other' },
  });
});

test('a new place records who added it and can be edited and removed by them', async () => {
  const ref = await createPlace(as(env, 'cy'), 'other', { name: 'New', status: 'loved', canChange: true });
  const saved = await peek(env, `places/${ref.id}`);
  assert.equal(saved.addedBy, 'other');
  assert.equal(saved.canChange, undefined);
  assert.equal((await peek(env, `workspaces/other/placeViews/${ref.id}`)).status, 'loved');
  await savePlace(as(env, 'cy'), 'other', ref.id, { name: 'Renamed' });
  assert.equal((await peek(env, `places/${ref.id}`)).name, 'Renamed');
  await removePlace(as(env, 'cy'), 'other', ref.id);
  assert.equal(await peek(env, `places/${ref.id}`), undefined);
});

test('any member can change a place their Lantern added', () =>
  assertSucceeds(savePlace(as(env, 'bo'), 'home', 'ours', { name: 'Better name' })));

for (const id of ['ours', 'old']) {
  test(`another Lantern cannot change or remove "${id}"`, async () => {
    await assertFails(savePlace(as(env, 'cy'), 'other', id, { name: 'Hacked' }));
    await assertFails(removePlace(as(env, 'cy'), 'other', id));
    assert.match((await peek(env, `places/${id}`)).name, /cafe/);
  });
}

test('another Lantern can still see every place and rate it', async () => {
  const all = await assertSucceeds(getDocs(collection(as(env, 'cy'), 'places')));
  assert.equal(all.size, 3);
  await assertSucceeds(savePlace(as(env, 'cy'), 'other', 'ours', { name: 'Ignored', status: 'loved' }, { opinionOnly: true }));
  assert.equal((await peek(env, 'places/ours')).name, 'Our cafe');
  assert.equal((await peek(env, 'workspaces/other/placeViews/ours')).status, 'loved');
});

test('the caretaker can change and remove older places', async () => {
  await assertSucceeds(savePlace(as(env, 'ann'), 'home', 'old', { name: 'Fixed' }));
  await assertSucceeds(removePlace(as(env, 'ann'), 'home', 'old'));
});

test('the caretaker cannot change a place another Lantern added', () =>
  assertFails(savePlace(as(env, 'ann'), 'home', 'theirs', { name: 'Hacked' })));

test('nobody can hand a place to someone else, claim one or drop its owner', async () => {
  await assertFails(updateDoc(doc(as(env, 'ann'), 'places/ours'), { addedBy: 'other' }));
  await assertFails(updateDoc(doc(as(env, 'ann'), 'places/ours'), { addedBy: deleteField() }));
  await assertFails(updateDoc(doc(as(env, 'cy'), 'places/old'), { addedBy: 'other' }));
  await assertFails(setDoc(doc(as(env, 'cy'), 'places/old'), { name: 'Hacked', addedBy: 'other' }));
});

test('a place cannot be added without an owner or in another Lantern\'s name', async () => {
  await assertFails(setDoc(doc(as(env, 'cy'), 'places/x'), { name: 'X' }));
  await assertFails(createPlace(as(env, 'cy'), 'home', { name: 'X' }));
});

test('signed-out visitors cannot see or change places', async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDocs(collection(db, 'places')));
  await assertFails(deleteDoc(doc(db, 'places/old')));
});

test('nobody can change the caretaker from the app', async () => {
  assert.equal(await getCaretaker(as(env, 'cy')), 'home');
  await assertFails(setDoc(doc(as(env, 'cy'), 'settings/places'), { caretaker: 'other' }));
  await assertFails(setDoc(doc(as(env, 'ann'), 'settings/places'), { caretaker: 'home' }));
});

test('with no caretaker set, older places are locked but owned ones still work', async () => {
  await env.withSecurityRulesDisabled(ctx => ctx.firestore().doc('settings/places').delete());
  assert.equal(await getCaretaker(as(env, 'ann')), null);
  await assertFails(savePlace(as(env, 'ann'), 'home', 'old', { name: 'X' }));
  await assertSucceeds(savePlace(as(env, 'ann'), 'home', 'ours', { name: 'X' }));
});

test('the app offers editing only to whoever looks after the place', () => {
  assert.equal(canChangePlace({ addedBy: 'home' }, 'home', 'home'), true);
  assert.equal(canChangePlace({ addedBy: 'other' }, 'home', 'home'), false);
  assert.equal(canChangePlace({}, 'home', 'home'), true);
  assert.equal(canChangePlace({}, 'other', 'home'), false);
  assert.equal(canChangePlace({}, 'other', null), true);
});
