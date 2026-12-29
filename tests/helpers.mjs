import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { setLogLevel } from 'firebase/firestore';

setLogLevel('silent'); // refused requests are expected here

// A local test database running the project's real rules.
export function startTestDb() {
  return initializeTestEnvironment({
    projectId: 'demo-lantern',
    firestore: {
      host: '127.0.0.1',
      port: 8085,
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
    },
  });
}

// Write starting data, ignoring the rules. docs: { 'path/to/doc': data }
export async function seed(env, docs) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const [path, data] of Object.entries(docs)) await ctx.firestore().doc(path).set(data);
  });
}

// Read a document's data, ignoring the rules (undefined if it doesn't exist).
export async function peek(env, path) {
  let data;
  await env.withSecurityRulesDisabled(async (ctx) => {
    data = (await ctx.firestore().doc(path).get()).data();
  });
  return data;
}

export const as = (env, uid) => env.authenticatedContext(uid).firestore();
