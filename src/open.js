const api = globalThis.browser ?? globalThis.chrome;

document.querySelector('#open').addEventListener('click', async () => {
  try {
    await api.tabs.create({ url: api.runtime.getURL('index.html') });
    window.close();
  } catch {
    const error = document.querySelector('#launch-error');
    error.textContent = 'Tab Manager could not open.';
    error.hidden = false;
  }
});
