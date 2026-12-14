import { after, before, describe, it } from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';

const projectId = 'demo-fortune-portfolio-rules';
const adminUid = '3GNemwBEgzRUvKUBNjvUSrWtMnz1';
const fixtures = {
  published: { slug: 'public', published: true },
  draft: { slug: 'draft', published: false },
  missing: { slug: 'missing' },
  nullStatus: { slug: 'null', published: null },
  stringStatus: { slug: 'string', published: 'true' },
  numericStatus: { slug: 'numeric', published: 1 },
  objectStatus: { slug: 'object', published: { value: true } }
};

describe('project publication rules', () => {
  let environment;
  let anonymous;
  let nonAdmin;
  let admin;

  before(async () => {
    if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8188') {
      throw new Error('Tests require the local Firestore emulator at 127.0.0.1:8188.');
    }
    environment = await initializeTestEnvironment({
      projectId,
      firestore: {
        host: '127.0.0.1',
        port: 8188,
        rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8')
      }
    });
    await environment.clearFirestore();
    await environment.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await Promise.all([
        ...Object.entries(fixtures).map(([id, data]) => setDoc(doc(db, 'projects', id), data)),
        setDoc(doc(db, 'protected', 'record'), { value: 'private' })
      ]);
    });
    anonymous = environment.unauthenticatedContext().firestore();
    nonAdmin = environment.authenticatedContext('not-the-admin').firestore();
    admin = environment.authenticatedContext(adminUid).firestore();
  });

  after(async () => {
    if (environment) await environment.cleanup();
  });

  for (const [label, client] of [
    ['anonymous', () => anonymous],
    ['authenticated non-admin', () => nonAdmin]
  ]) {
    it(`allows ${label} to read published documents`, async () => {
      const snapshot = await assertSucceeds(getDoc(doc(client(), 'projects', 'published')));
      assert.equal(snapshot.data().published, true);
    });

    it(`denies ${label} reads of drafts and invalid publication states`, async () => {
      for (const id of ['draft', 'missing', 'nullStatus', 'stringStatus', 'numericStatus', 'objectStatus']) {
        await assertFails(getDoc(doc(client(), 'projects', id)));
      }
    });

    it(`denies ${label} unrestricted and slug-only queries`, async () => {
      const projects = collection(client(), 'projects');
      await assertFails(getDocs(projects));
      await assertFails(getDocs(query(projects, where('slug', '==', 'public'))));
    });

    it(`allows ${label} publication-constrained queries`, async () => {
      const projects = collection(client(), 'projects');
      const list = await assertSucceeds(getDocs(query(projects, where('published', '==', true))));
      assert.deepEqual(list.docs.map(snapshot => snapshot.id), ['published']);
      const detail = await assertSucceeds(getDocs(query(
        projects, where('slug', '==', 'public'), where('published', '==', true)
      )));
      assert.deepEqual(detail.docs.map(snapshot => snapshot.id), ['published']);
      const draft = await assertSucceeds(getDocs(query(
        projects, where('slug', '==', 'draft'), where('published', '==', true)
      )));
      assert.equal(draft.empty, true);
    });

    it(`denies ${label} project writes`, async () => {
      const db = client();
      await assertFails(setDoc(doc(db, 'projects', 'new'), { published: true }));
      await assertFails(updateDoc(doc(db, 'projects', 'published'), { published: false }));
      await assertFails(deleteDoc(doc(db, 'projects', 'published')));
    });
  }

  it('allows the admin to read every project and query without filters', async () => {
    for (const id of Object.keys(fixtures)) {
      const snapshot = await assertSucceeds(getDoc(doc(admin, 'projects', id)));
      assert.equal(snapshot.exists(), true);
    }
    const snapshot = await assertSucceeds(getDocs(collection(admin, 'projects')));
    assert.deepEqual(snapshot.docs.map(item => item.id).sort(), Object.keys(fixtures).sort());
  });

  it('allows admin project creation, updates, and deletion', async () => {
    const project = doc(admin, 'projects', 'admin-created');
    await assertSucceeds(setDoc(project, { published: false }));
    await assertSucceeds(updateDoc(project, { published: true }));
    const snapshot = await assertSucceeds(getDoc(project));
    assert.equal(snapshot.data().published, true);
    await assertSucceeds(deleteDoc(project));
  });

  it('denies access to unrelated collections, including for the admin', async () => {
    for (const db of [anonymous, nonAdmin, admin]) {
      await assertFails(getDoc(doc(db, 'protected', 'record')));
      await assertFails(getDocs(collection(db, 'protected')));
      await assertFails(setDoc(doc(db, 'protected', 'new'), { value: 'denied' }));
    }
  });
});
