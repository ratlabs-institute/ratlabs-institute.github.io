import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { extname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseFrontmatter } from '@astrojs/internal-helpers/frontmatter';
import type { Loader } from 'astro/loaders';

async function findMarkdownFiles(directory: string): Promise<string[]> {
  if (!existsSync(directory)) return [];

  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) return findMarkdownFiles(path);
    return extname(entry.name).toLowerCase() === '.md' ? [path] : [];
  }));

  return nested.flat();
}

function normalizePath(path: string) {
  return path.replaceAll('\\', '/');
}

export function markdownContentLoader(base: string): Loader {
  return {
    name: `local-markdown-loader:${base}`,
    load: async ({ config, store, parseData, renderMarkdown, generateDigest, watcher }) => {
      const projectRoot = fileURLToPath(config.root);
      const contentRoot = resolve(projectRoot, base);

      const loadFile = async (filePath: string) => {
        const source = await readFile(filePath, 'utf8');
        const { frontmatter, content } = parseFrontmatter(source);
        const relativeEntryPath = normalizePath(relative(contentRoot, filePath));
        const generatedId = relativeEntryPath.replace(/\.md$/i, '');
        const id = typeof frontmatter.slug === 'string' ? frontmatter.slug : generatedId;
        const data = await parseData({ id, data: frontmatter, filePath });
        const rendered = await renderMarkdown(content, { fileURL: pathToFileURL(filePath) });

        store.set({
          id,
          data,
          body: content,
          filePath: normalizePath(relative(projectRoot, filePath)),
          digest: generateDigest(source),
          rendered,
          assetImports: rendered.metadata?.imagePaths,
        });
      };

      store.clear();
      const files = await findMarkdownFiles(contentRoot);
      await Promise.all(files.map(loadFile));

      if (watcher) {
        watcher.add(contentRoot);
        watcher.on('add', async (filePath) => {
          if (filePath.startsWith(contentRoot) && extname(filePath).toLowerCase() === '.md') {
            await loadFile(filePath);
          }
        });
        watcher.on('change', async (filePath) => {
          if (filePath.startsWith(contentRoot) && extname(filePath).toLowerCase() === '.md') {
            await loadFile(filePath);
          }
        });
        watcher.on('unlink', (filePath) => {
          if (!filePath.startsWith(contentRoot) || extname(filePath).toLowerCase() !== '.md') return;
          const relativeEntryPath = normalizePath(relative(contentRoot, filePath));
          store.delete(relativeEntryPath.replace(/\.md$/i, ''));
        });
      }
    },
  };
}
