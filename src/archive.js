const FORMAT = 'tab-manager';
const VERSION = 1;
const COLORS = new Set(['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange']);
const UUID = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/;

export function isWebUrl(value) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return false;

  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

export function validateArchive(value) {
  if (!value || typeof value.id !== 'string' || !UUID.test(value.id) ||
      typeof value.title !== 'string' || typeof value.savedAt !== 'string') {
    throw new Error('Each saved group needs a valid ID, title, and save date.');
  }

  const timestamp = Date.parse(value.savedAt);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== value.savedAt) {
    throw new Error('Save dates must use ISO 8601 UTC with milliseconds.');
  }

  if (!Array.isArray(value.tabs) || value.tabs.length === 0) {
    throw new Error('Each saved group needs at least one tab.');
  }

  const tabs = value.tabs.map((tab) => {
    if (!tab || typeof tab.title !== 'string' || !isWebUrl(tab.url)) {
      throw new Error('Each tab needs a title and an HTTP or HTTPS URL.');
    }
    return { url: tab.url, title: tab.title };
  });

  const archive = { id: value.id, title: value.title, savedAt: value.savedAt, tabs };

  if (value.color !== undefined) {
    if (!COLORS.has(value.color)) throw new Error('A saved group has an unsupported color.');
    archive.color = value.color;
  }

  if (value.collapsed !== undefined) {
    if (typeof value.collapsed !== 'boolean') throw new Error('A collapsed state must be true or false.');
    archive.collapsed = value.collapsed;
  }

  return archive;
}

export function createArchive(fields) {
  return validateArchive({
    ...fields,
    id: crypto.randomUUID(),
    savedAt: new Date().toISOString(),
  });
}

export function createArchiveFromLinks(title, text) {
  const name = title.trim();
  if (!name) throw new Error('Enter a name for the group.');

  const urls = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (urls.some((url) => !isWebUrl(url))) {
    throw new Error('Paste one complete HTTP or HTTPS URL per line.');
  }

  return createArchive({ title: name, tabs: urls.map((url) => ({ url, title: '' })) });
}

export function encodeArchives(archives) {
  return JSON.stringify({ format: FORMAT, version: VERSION, archives }, null, 2) + '\n';
}

export function decodeArchives(text) {
  let document;
  try {
    document = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('This file does not contain valid JSON.');
  }

  if (document?.format !== FORMAT || document.version !== VERSION || !Array.isArray(document.archives)) {
    throw new Error('Choose a Tab Manager version 1 export.');
  }

  return document.archives.map(validateArchive);
}
