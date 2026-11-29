import { cp, copyFile, mkdir, rm } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

for (const browser of ['chrome', 'safari']) {
  const output = new URL(`dist/${browser}/`, root);
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  await cp(new URL('src/', root), output, { recursive: true });
  await copyFile(new URL(`manifests/${browser}.json`, root), new URL('manifest.json', output));
  await copyFile(new URL('LICENSE', root), new URL('LICENSE', output));
  console.log(`Built dist/${browser}`);
}
