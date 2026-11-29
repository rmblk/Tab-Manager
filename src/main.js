import { createArchiveFromLinks, decodeArchives, encodeArchives } from './archive.js';
import { createBrowser } from './browser.js';
import { createLibrary } from './storage.js';

const api = globalThis.browser ?? globalThis.chrome;
const browser = createBrowser(api);
const library = createLibrary(api.storage.local);
const element = (id) => document.getElementById(id);
const nameOf = (group) => group.title || 'Untitled group';
const tabsLabel = (count) => `${count} ${count === 1 ? 'tab' : 'tabs'}`;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

let windowId;
let busy = false;

function setStatus(message, error = false) {
  const status = element('status');
  status.textContent = message;
  status.classList.toggle('error', error);
}

async function run(action) {
  if (busy) return;
  busy = true;
  try {
    await action();
  } catch (error) {
    setStatus(error.message || 'Something went wrong.', true);
  } finally {
    busy = false;
  }
}

function groupRow(group, action, onAction) {
  const row = element('group-row').content.firstElementChild.cloneNode(true);
  const title = nameOf(group);
  row.querySelector('h3').textContent = title;
  if (group.color !== undefined) row.dataset.color = group.color;

  const button = row.querySelector('.group-action');
  button.textContent = action;
  button.setAttribute('aria-label', `${action} ${title}`);
  button.addEventListener('click', () => run(onAction));
  return row;
}

async function renderOpenGroups() {
  const groups = await browser.listGroups(windowId);
  element('no-open').hidden = groups.length !== 0;
  element('open-groups').replaceChildren(...groups.map((group) => groupRow(group, 'Save', async () => {
    const { archive, skipped } = await browser.captureGroup(windowId, group.id);
    await library.add(archive);
    await renderLibrary();
    const omitted = skipped ? ` Skipped ${tabsLabel(skipped)} without a shareable URL.` : '';
    setStatus(`Saved ${tabsLabel(archive.tabs.length)} from ${nameOf(archive)}.${omitted}`);
  })));
}

function renderExport(archives) {
  const link = element('export');
  if (link.hasAttribute('href')) URL.revokeObjectURL(link.href);

  const empty = archives.length === 0;
  link.hidden = empty;
  element('export-preview').hidden = empty;
  if (empty) {
    link.removeAttribute('href');
    element('export-text').value = '';
    return;
  }

  const json = encodeArchives(archives);
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  element('export-text').value = json;
}

async function renderLibrary() {
  const archives = await library.list();
  element('empty-library').hidden = archives.length !== 0;
  element('saved-groups').replaceChildren(...archives.map((archive) => {
    const title = nameOf(archive);
    const row = groupRow(archive, browser.supportsGroups ? 'Restore' : 'Open tabs', async () => {
      const count = await browser.restore(windowId, archive);
      setStatus(`Opened ${tabsLabel(count)} from ${title}.`);
    });

    const meta = row.querySelector('p');
    meta.textContent = `${tabsLabel(archive.tabs.length)} · ${dateFormat.format(new Date(archive.savedAt))}`;
    meta.hidden = false;

    const remove = row.querySelector('.delete');
    remove.hidden = false;
    remove.setAttribute('aria-label', `Delete ${title} from saved groups`);
    remove.addEventListener('click', () => run(async () => {
      if (!window.confirm(`Remove “${title}” from this device?`)) return;
      await library.remove(archive.id);
      await renderLibrary();
      setStatus(`Removed ${title}.`);
    }));

    return row;
  }));
  renderExport(archives);
}

element('refresh').addEventListener('click', () => run(async () => {
  await renderOpenGroups();
  setStatus('Refreshed open groups.');
}));

element('links-form').addEventListener('submit', (event) => {
  event.preventDefault();
  run(async () => {
    const archive = createArchiveFromLinks(element('group-name').value, element('links').value);
    await library.add(archive);
    event.target.reset();
    await renderLibrary();
    setStatus(`Saved ${tabsLabel(archive.tabs.length)} from ${archive.title}.`);
  });
});

const fileInput = element('import-file');
element('import').addEventListener('click', () => {
  if (!busy) fileInput.click();
});
fileInput.addEventListener('change', () => {
  const [file] = fileInput.files;
  fileInput.value = '';
  if (!file) return;

  run(async () => {
    const archives = decodeArchives(await file.text());
    const count = await library.import(archives);
    await renderLibrary();
    const skipped = archives.length - count;
    const omitted = skipped ? ` Skipped ${skipped} already in your library or repeated in the file.` : '';
    setStatus(`Imported ${count} ${count === 1 ? 'group' : 'groups'}.${omitted}`);
  });
});

await run(async () => {
  windowId = await browser.currentWindowId();
  await renderLibrary();
  element('library').hidden = false;

  if (browser.supportsGroups) {
    element('native').hidden = false;
    await renderOpenGroups();
  } else {
    element('manual').hidden = false;
  }
});
