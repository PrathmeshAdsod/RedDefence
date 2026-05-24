import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist', import.meta.url));

const removeMaps = async (dir) => {
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }

  await Promise.all(
    entries.map(async (entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        await removeMaps(path);
        return;
      }
      if (entry.isFile() && entry.name.endsWith('.map')) {
        await rm(path, { force: true });
      }
    })
  );
};

await removeMaps(root);
