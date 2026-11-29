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

test('Chrome lists current-window ungrouped tabs in order and saves only selected web tabs', async () => {
  const browser = createBrowser({
    runtime: { getURL: () => 'chrome-extension://tab-manager/' },
    tabGroups: { TAB_GROUP_ID_NONE: -1 },
    tabs: {
      query: async (properties) => {
        assert.deepEqual(properties, { windowId: 3, groupId: -1 });
        return [
          { id: 4, index: 5, url: 'https://example.com/last', title: 'Last' },
          { id: 2, index: 0, url: 'https://example.com/pinned', title: 'Pinned', pinned: true },
          { id: 3, index: 3, url: 'chrome://settings/' },
          { id: 1, index: 4, url: 'chrome-extension://tab-manager/index.html' },
          { id: 6, index: 2, url: 'https://example.com/unselected' },
          { id: 5, index: 1, url: 'https://example.com/private', incognito: true },
        ];
      },
    },
  });

  assert.deepEqual((await browser.listUngroupedTabs(3)).map((tab) => tab.id), [2, 6, 3, 4]);
  const { archive, skipped } = await browser.captureUngrouped(3, [4, 3, 2], 'Selected tabs');
  assert.equal(skipped, 1);
  assert.deepEqual(archive.tabs, [
    { url: 'https://example.com/pinned', title: 'Pinned' },
    { url: 'https://example.com/last', title: 'Last' },
  ]);
});

test('Chrome groups only fresh unpinned selections and keeps the existing group settings', async () => {
  const grouped = [];
  const updated = [];
  const browser = createBrowser({
    runtime: { getURL: () => 'chrome-extension://tab-manager/' },
    tabGroups: {
      TAB_GROUP_ID_NONE: -1,
      get: async () => ({ windowId: 3 }),
      update: async (...args) => updated.push(args),
    },
    tabs: {
      query: async () => [{ id: 3, index: 2 }, { id: 2, index: 1 }, { id: 1, index: 0, pinned: true }],
      group: async (properties) => {
        grouped.push(properties);
        return 5;
      },
    },
  });

  await assert.rejects(browser.groupUngrouped(3, [1, 2], { title: 'New' }), /Unpin/);
  await assert.rejects(browser.groupUngrouped(3, [2, 9], { groupId: 4 }), /closed, moved, or joined/);
  assert.deepEqual(grouped, []);

  assert.equal(await browser.groupUngrouped(3, [3, 2], { groupId: 4 }), 2);
  assert.equal(await browser.groupUngrouped(3, [2], { title: 'New' }), 1);
  assert.deepEqual(grouped, [
    { tabIds: [2, 3], groupId: 4 },
    { tabIds: [2], createProperties: { windowId: 3 } },
  ]);
  assert.deepEqual(updated, [[5, { title: 'New' }]]);
});
