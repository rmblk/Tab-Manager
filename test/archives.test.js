import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { decodeArchives, encodeArchives } from '../src/archive.js';
import { createLibrary } from '../src/storage.js';

const example = await readFile(new URL('../examples/archive.v1.json', import.meta.url), 'utf8');
const sampleDocument = JSON.parse(example);
const [sampleArchive] = sampleDocument.archives;

function createTestStorage() {
  const entries = new Map();
  const writes = [];

  return {
    writes,
    async get(keys) {
      if (keys === null) return Object.fromEntries(entries);
      return Object.fromEntries(keys.filter((key) => entries.has(key)).map((key) => [key, entries.get(key)]));
    },
    async set(values) {
      writes.push(values);
      for (const [key, value] of Object.entries(values)) entries.set(key, value);
    },
  };
}

test('the example retains group metadata and tab order after a JSON round trip', () => {
  const archives = decodeArchives(example);
  assert.deepEqual(archives, sampleDocument.archives);
  assert.deepEqual(JSON.parse(encodeArchives(archives)), sampleDocument);
});

test('decode rejects an unsupported archive version', () => {
  const futureDocument = { ...sampleDocument, version: 2 };
  assert.throws(() => decodeArchives(JSON.stringify(futureDocument)), /version 1/);
});

test('decode rejects a tab with a non-web URL', () => {
  const invalid = structuredClone(sampleDocument);
  invalid.archives[0].tabs[0].url = 'javascript:alert(1)';
  assert.throws(() => decodeArchives(JSON.stringify(invalid)), /HTTP or HTTPS URL/);
});

test('import skips duplicate IDs and preserves the archive already in device storage', async () => {
  const storage = createTestStorage();
  const library = createLibrary(storage);
  const duplicate = { ...sampleArchive, title: 'Duplicate title' };

  assert.equal(await library.import([sampleArchive, duplicate]), 1);
  assert.equal(await library.import([duplicate]), 0);
  assert.deepEqual(await library.list(), [sampleArchive]);
  assert.equal(storage.writes.length, 1);
});

test('import validates the whole batch before writing any archive', async () => {
  const storage = createTestStorage();
  const library = createLibrary(storage);
  const invalid = { ...sampleArchive, id: 'e6a0d834-4707-4a96-a4e3-fdf1c73b406c', tabs: [] };

  await assert.rejects(library.import([sampleArchive, invalid]), /at least one tab/);
  assert.equal(storage.writes.length, 0);
  assert.deepEqual(await library.list(), []);
});
