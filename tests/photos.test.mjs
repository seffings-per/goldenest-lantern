import { test, before, beforeEach, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteObject, getMetadata, ref, uploadBytes } from 'firebase/storage';

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-lantern',
    storage: { host: '127.0.0.1', port: 9199, rules: readFileSync(new URL('../storage.rules', import.meta.url), 'utf8') },
  });
});
after(() => env.cleanup());

const photo = (uid, name) => ref((uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).storage(), `place-photos/${name}`);
const put = (uid, name, contentType = 'image/jpeg', size = 10) => uploadBytes(photo(uid, name), new Uint8Array(size), { contentType });

beforeEach(async () => {
  await env.clearStorage();
  await env.withSecurityRulesDisabled(ctx => uploadBytes(ref(ctx.storage(), 'place-photos/p1.jpg'), new Uint8Array(10), { contentType: 'image/jpeg' }));
});

test('a signed-in person can add a new photo', () => assertSucceeds(put('ann', 'p1-abc123.jpg')));
test('nobody can replace a photo that is already there', () => assertFails(put('ann', 'p1.jpg')));
test('nobody can delete a photo', () => assertFails(deleteObject(photo('ann', 'p1.jpg'))));
test('anyone can view a photo by its address', () => assertSucceeds(getMetadata(photo(null, 'p1.jpg'))));
test('a signed-out visitor cannot add a photo', () => assertFails(put(null, 'x.jpg')));
test('other kinds of file are refused', () => assertFails(put('ann', 'x.jpg', 'text/html')));
test('a file over 15 MB is refused', () => assertFails(put('ann', 'x.jpg', 'image/jpeg', 15 * 1024 * 1024 + 1)));
