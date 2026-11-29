import { createArchive, isWebUrl, validateArchive } from './archive.js';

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

  return {
    supportsGroups,
    currentWindowId,

    async listGroups(windowId) {
      return api.tabGroups.query({ windowId });
    },

    async captureGroup(windowId, groupId) {
      const [group, openTabs] = await Promise.all([
        api.tabGroups.get(groupId),
        api.tabs.query({ windowId, groupId }),
      ]);

      if (group.windowId !== windowId) throw new Error('This group moved. Refresh the group list.');

      const tabs = openTabs
        .filter((tab) => !tab.incognito && isWebUrl(tab.url))
        .sort((first, second) => first.index - second.index)
        .map((tab) => ({ url: tab.url, title: tab.title ?? '' }));

      if (tabs.length === 0) throw new Error('This group has no HTTP or HTTPS tabs to save.');

      const archive = createArchive({ title: group.title ?? '', color: group.color, collapsed: group.collapsed, tabs });
      return { archive, skipped: openTabs.length - tabs.length };
    },

    async restore(windowId, value) {
      const archive = validateArchive(value);
      const restored = [];

      try {
        for (const tab of archive.tabs) {
          restored.push(await api.tabs.create({ windowId, url: tab.url, active: false }));
        }
        if (supportsGroups) {
          const groupId = await api.tabs.group({
            tabIds: restored.map((tab) => tab.id),
            createProperties: { windowId },
          });
          await api.tabGroups.update(groupId, {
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
