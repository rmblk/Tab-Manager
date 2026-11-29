import { validateArchive } from './archive.js';

const PREFIX = 'tab-manager.archive.v1.';

export function createLibrary(storage) {
  return {
    async list() {
      const values = await storage.get(null);
      return Object.entries(values)
        .filter(([key]) => key.startsWith(PREFIX))
        .map(([, archive]) => validateArchive(archive))
        .sort((first, second) => second.savedAt.localeCompare(first.savedAt));
    },

    async add(archive) {
      const record = validateArchive(archive);
      await storage.set({ [PREFIX + record.id]: record });
    },

    async import(archives) {
      const entries = new Map();
      for (const archive of archives.map(validateArchive)) {
        const key = PREFIX + archive.id;
        if (!entries.has(key)) entries.set(key, archive);
      }
      if (entries.size === 0) return 0;

      const existing = await storage.get([...entries.keys()]);
      for (const key of Object.keys(existing)) entries.delete(key);
      if (entries.size) await storage.set(Object.fromEntries(entries));
      return entries.size;
    },

    async remove(id) {
      await storage.remove(PREFIX + id);
    },
  };
}
