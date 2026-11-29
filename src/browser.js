import { createArchive, isWebUrl, validateArchive } from './archive.js';

function captureTabs(openTabs, fields) {
  const tabs = openTabs
    .filter((tab) => !tab.incognito && isWebUrl(tab.url))
    .sort((first, second) => first.index - second.index)
    .map((tab) => ({ url: tab.url, title: tab.title ?? '' }));

  if (tabs.length === 0) throw new Error('There are no HTTP or HTTPS tabs to save.');

  return {
    archive: createArchive({ ...fields, tabs }),
    skipped: openTabs.length - tabs.length,
  };
}

export function createBrowser(api) {
  const supportsGroups = typeof api.tabGroups?.query === 'function' && typeof api.tabs.group === 'function';

  async function currentWindowId() {
    const tab = await api.tabs.getCurrent();
    if (api.extension?.inIncognitoContext || tab?.incognito) {
      throw new Error('Open Tab Manager in a regular browser window.');
    }
    if (!Number.isInteger(tab?.windowId) || tab.windowId < 0) {
      throw new Error('Open Tab Manager in a browser tab.');
    }
    return tab.windowId;
  }

  async function listUngroupedTabs(windowId) {
    const ownPages = api.runtime.getURL('');
    const tabs = await api.tabs.query({ windowId, groupId: api.tabGroups.TAB_GROUP_ID_NONE });
    return tabs
      .filter((tab) => Number.isInteger(tab.id) && !tab.incognito &&
        !tab.url?.startsWith(ownPages) && !tab.pendingUrl?.startsWith(ownPages))
      .sort((first, second) => first.index - second.index);
  }

  async function selectedUngroupedTabs(windowId, tabIds) {
    const selected = new Set(tabIds);
    if (selected.size === 0) throw new Error('Select at least one tab.');

    const tabs = (await listUngroupedTabs(windowId)).filter((tab) => selected.has(tab.id));
    if (tabs.length !== selected.size) {
      throw new Error('Some selected tabs have closed, moved, or joined a group. Review the updated selection.');
    }
    return tabs;
  }

  async function createGroup(windowId, tabIds, fields) {
    const groupId = await api.tabs.group({ tabIds, createProperties: { windowId } });
    try {
      await api.tabGroups.update(groupId, fields);
    } catch (cause) {
      throw new Error('Chrome grouped the tabs but could not apply the group settings.', { cause });
    }
  }

  return {
    supportsGroups,
    currentWindowId,
    listUngroupedTabs,

    async captureUngrouped(windowId, tabIds, title) {
      return captureTabs(await selectedUngroupedTabs(windowId, tabIds), { title });
    },

    async groupUngrouped(windowId, tabIds, { groupId, title }) {
      if (groupId !== undefined) {
        const group = await api.tabGroups.get(groupId);
        if (group.windowId !== windowId) throw new Error('The destination group moved to another window.');
      }

      const tabs = await selectedUngroupedTabs(windowId, tabIds);
      if (tabs.some((tab) => tab.pinned)) throw new Error('Unpin the selected tabs before grouping them.');

      const ids = tabs.map((tab) => tab.id);
      if (groupId === undefined) {
        await createGroup(windowId, ids, { title });
      } else {
        await api.tabs.group({ tabIds: ids, groupId });
      }
      return ids.length;
    },

    async listGroups(windowId) {
      return api.tabGroups.query({ windowId });
    },

    async captureGroup(windowId, groupId) {
      const [group, openTabs] = await Promise.all([
        api.tabGroups.get(groupId),
        api.tabs.query({ windowId, groupId }),
      ]);

      if (group.windowId !== windowId) throw new Error('This group moved. Refresh the group list.');

      return captureTabs(openTabs, { title: group.title ?? '', color: group.color, collapsed: group.collapsed });
    },

    async restore(windowId, value) {
      const archive = validateArchive(value);
      const restored = [];

      try {
        for (const tab of archive.tabs) {
          restored.push(await api.tabs.create({ windowId, url: tab.url, active: false }));
        }
        if (supportsGroups) {
          await createGroup(windowId, restored.map((tab) => tab.id), {
            title: archive.title,
            color: archive.color ?? 'grey',
            collapsed: archive.collapsed ?? false,
          });
        }
      } catch (cause) {
        const message = restored.length === archive.tabs.length
          ? `Opened ${restored.length} tabs, but Chrome could not finish recreating the group.`
          : `Opened ${restored.length} of ${archive.tabs.length} tabs.`;
        throw new Error(`${message} The saved group is still in your library.`, { cause });
      }

      return restored.length;
    },
  };
}
