import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createArchiveFromLinks } from '../src/archive.js';
import { createBrowser } from '../src/browser.js';

const links = 'https://example.com/first\r\n\r\nhttps://example.com/second';

test('Safari-style restore opens pasted links in order with no native group calls', async () => {
  const created = [];
  const browser = createBrowser({
    tabs: {
      getCurrent: async () => ({ windowId: 3 }),
      create: async (properties) => created.push(properties),
    },
  });
  const archive = createArchiveFromLinks('  Example group  ', links);

  assert.equal(browser.supportsGroups, false);
  assert.equal(archive.title, 'Example group');
  assert.equal(await browser.restore(await browser.currentWindowId(), archive), 2);
  assert.deepEqual(created, [
    { windowId: 3, url: 'https://example.com/first', active: false },
    { windowId: 3, url: 'https://example.com/second', active: false },
  ]);
});

test('a failed tab creation reports how many tabs opened and stops the restore', async () => {
  const attempted = [];
  const browser = createBrowser({
    tabs: {
      async create({ url }) {
        attempted.push(url);
        if (attempted.length === 2) throw new Error('Window closed');
        return { id: 1 };
      },
    },
  });
  const archive = createArchiveFromLinks('Example group', `${links}\nhttps://example.com/third`);

  await assert.rejects(browser.restore(3, archive), /Opened 1 of 3 tabs/);
  assert.equal(attempted.length, 2);
});
