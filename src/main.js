import { createArchiveFromLinks, decodeArchives, encodeArchives, isWebUrl } from './archive.js';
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
let ungroupedTabs = [];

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

function renderOpenGroups(groups) {
  element('no-open').hidden = groups.length !== 0;
  element('open-groups').replaceChildren(...groups.map((group) => groupRow(group, 'Save', async () => {
    const { archive, skipped } = await browser.captureGroup(windowId, group.id);
    await library.add(archive);
    await renderLibrary();
    const omitted = skipped ? ` Skipped ${tabsLabel(skipped)} without a shareable URL.` : '';
    setStatus(`Saved ${tabsLabel(archive.tabs.length)} from ${nameOf(archive)}.${omitted}`);
  })));
}

function tabChoices() {
  return [...element('ungrouped-tabs').querySelectorAll('input')];
}

function selectedTabIds() {
  return tabChoices().filter((checkbox) => checkbox.checked).map((checkbox) => Number(checkbox.value));
}

function updateTabSelection() {
  const selectedIds = new Set(selectedTabIds());
  const tabs = ungroupedTabs.filter((tab) => selectedIds.has(tab.id));
  const hasPinned = tabs.some((tab) => tab.pinned);
  const canGroup = tabs.length > 0 && !hasPinned;
  const canSave = tabs.some((tab) => isWebUrl(tab.url));
  const selectAll = element('select-all-tabs');
  selectAll.checked = tabs.length > 0 && tabs.length === ungroupedTabs.length;
  selectAll.indeterminate = tabs.length > 0 && !selectAll.checked;
  element('selection-count').textContent = `${tabs.length} selected`;
  element('pinned-note').hidden = !hasPinned;
  element('group-selection').disabled = !canGroup;
  element('save-selection').disabled = !canSave;
  element('group-save-selection').disabled = !canGroup || !canSave;
}

function renderUngroupedTabs(tabs, groups) {
  const selectedIds = new Set(selectedTabIds());
  ungroupedTabs = tabs;
  element('no-ungrouped').hidden = tabs.length !== 0;
  element('ungrouped-form').hidden = tabs.length === 0;

  element('ungrouped-tabs').replaceChildren(...tabs.map((tab) => {
    const row = element('tab-row').content.firstElementChild.cloneNode(true);
    const checkbox = row.querySelector('input');
    const title = row.querySelector('.tab-title');
    const meta = row.querySelector('.tab-meta');
    checkbox.value = tab.id;
    checkbox.checked = selectedIds.has(tab.id);
    title.id = `tab-title-${tab.id}`;
    title.textContent = tab.title || tab.url || 'Untitled tab';
    meta.id = `tab-meta-${tab.id}`;
    meta.textContent = [tab.pinned && 'Pinned', !isWebUrl(tab.url) && 'Unavailable for saving', tab.url]
      .filter(Boolean).join(' · ');
    if (tab.url) meta.title = tab.url;
    checkbox.setAttribute('aria-labelledby', title.id);
    checkbox.setAttribute('aria-describedby', meta.id);
    return row;
  }));

  const destination = element('destination');
  const previous = destination.value;
  destination.replaceChildren(new Option('New group', ''), ...groups.map((group) => new Option(nameOf(group), group.id)));
  destination.value = groups.some((group) => String(group.id) === previous) ? previous : '';
  updateTabSelection();
}

async function renderOpenWorkspace() {
  windowId = await browser.currentWindowId();
  const [groups, tabs] = await Promise.all([browser.listGroups(windowId), browser.listUngroupedTabs(windowId)]);
  renderOpenGroups(groups);
  renderUngroupedTabs(tabs, groups);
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
      if (browser.supportsGroups) await renderOpenWorkspace();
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
  await renderOpenWorkspace();
  setStatus('Refreshed open tabs and groups.');
}));

element('select-all-tabs').addEventListener('change', (event) => {
  for (const checkbox of tabChoices()) checkbox.checked = event.target.checked;
  updateTabSelection();
});

element('ungrouped-tabs').addEventListener('change', updateTabSelection);

element('ungrouped-form').addEventListener('submit', (event) => {
  event.preventDefault();
  run(async () => {
    const action = event.submitter?.value ?? 'group';
    const tabIds = selectedTabIds();
    const destination = element('destination');
    const groupId = destination.value === '' ? undefined : Number(destination.value);
    const fallbackTitle = groupId === undefined ? 'Selected tabs' : destination.selectedOptions[0].text;
    const title = element('selection-title').value.trim() || fallbackTitle;
    let saved = '';

    try {
      if (action !== 'group') {
        const { archive, skipped } = await browser.captureUngrouped(windowId, tabIds, title);
        await library.add(archive);
        const omitted = skipped ? ` Skipped ${tabsLabel(skipped)} without a shareable URL.` : '';
        saved = `Saved ${tabsLabel(archive.tabs.length)} as ${title}.${omitted}`;
        await renderLibrary();
      }

      if (action !== 'save') {
        const count = await browser.groupUngrouped(windowId, tabIds, { groupId, title });
        const grouped = `Grouped ${tabsLabel(count)}.`;
        setStatus(saved ? `${grouped} ${saved}` : grouped);
      } else {
        setStatus(saved);
      }
    } catch (error) {
      if (saved) throw new Error(`${saved} ${error.message}`, { cause: error });
      throw error;
    } finally {
      await renderOpenWorkspace();
    }
  });
});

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
    await renderOpenWorkspace();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) run(renderOpenWorkspace);
    });
  } else {
    element('manual').hidden = false;
  }
});
