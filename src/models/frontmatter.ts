import { App, TFile } from 'obsidian';

export interface BookBridgeFrontmatter {
  bookstack_id: number;
  bookstack_type: 'page' | 'chapter';
  bookstack_updated_at: string;
  bookstack_book_id: number;
  bookstack_chapter_id?: number;
}

/**
 * Set BookBridge frontmatter on a file.
 */
export async function setFrontmatter(
  app: App,
  file: TFile,
  data: BookBridgeFrontmatter,
  /** When given (pull), replaces the note's `tags` with these BookStack tags. */
  remoteTags?: string[],
): Promise<void> {
  await app.fileManager.processFrontMatter(file, (fm) => {
    if (remoteTags && remoteTags.length > 0) {
      fm.tags = remoteTags;
    }
    fm.bookstack_id = data.bookstack_id;
    fm.bookstack_type = data.bookstack_type;
    fm.bookstack_updated_at = data.bookstack_updated_at;
    fm.bookstack_book_id = data.bookstack_book_id;
    if (data.bookstack_chapter_id) {
      fm.bookstack_chapter_id = data.bookstack_chapter_id;
    }
  });
}

/**
 * Read BookBridge frontmatter from a file.
 * Returns null if the file doesn't have BookBridge frontmatter.
 */
export function readFrontmatter(
  app: App,
  file: TFile,
): BookBridgeFrontmatter | null {
  const cache = app.metadataCache.getFileCache(file);
  const fm = cache?.frontmatter;

  if (!fm || typeof fm.bookstack_id !== 'number') {
    return null;
  }

  return {
    bookstack_id: fm.bookstack_id,
    bookstack_type: fm.bookstack_type || 'page',
    bookstack_updated_at: fm.bookstack_updated_at || '',
    bookstack_book_id: fm.bookstack_book_id || 0,
    bookstack_chapter_id: fm.bookstack_chapter_id,
  };
}

/**
 * Return the raw frontmatter block (including both `---` lines and the
 * trailing newline), or an empty string when the content has none.
 * Used by pull to keep user keys such as `aliases`, `tags`, `cssclasses`.
 */
export function extractFrontmatterBlock(content: string): string {
  const match = content.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  return match ? match[0] : '';
}

/** Normalize Obsidian frontmatter `tags` (array, comma/space string, `#tag`) to a list. */
export function normalizeObsidianTags(raw: unknown): string[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (typeof raw === 'string') list = raw.split(/[,\s]+/);
  const tags = list
    .filter((t): t is string | number => typeof t === 'string' || typeof t === 'number')
    .map((t) => String(t).trim().replace(/^#/, ''))
    .filter((t) => t.length > 0);
  return [...new Set(tags)];
}

/**
 * Merge local Obsidian tags into BookStack tags for a push.
 * Obsidian tags become value-less BookStack tags; remote tags that carry a
 * value (e.g. `cloud: aws`, set in BookStack) are kept untouched.
 */
export function mergeTagsForPush(
  localTags: string[],
  remoteTags: { name: string; value: string }[],
): { name: string; value: string }[] {
  const withValue = remoteTags.filter((t) => (t.value ?? '') !== '');
  return [
    ...localTags.map((name) => ({ name, value: '' })),
    ...withValue.map((t) => ({ name: t.name, value: t.value })),
  ];
}

/** Value-less BookStack tags → Obsidian tag names. */
export function obsidianTagsFromRemote(remoteTags: { name: string; value: string }[] | undefined): string[] {
  if (!remoteTags) return [];
  return normalizeObsidianTags(
    remoteTags.filter((t) => (t.value ?? '') === '').map((t) => t.name.replace(/\s+/g, '-')),
  );
}

/**
 * Strip frontmatter from markdown content to get pure content for hashing.
 */
export function stripFrontmatter(content: string): string {
  const match = content.match(/^---\n[\s\S]*?\n---\n/);
  if (match) {
    return content.slice(match[0].length);
  }
  return content;
}

/**
 * Strip the navigation line injected by pull (↑ [[...]] · ← [[...]] · → [[...]]).
 * This line is not part of the actual content and must be excluded from hash computation.
 */
export function stripNavLine(content: string): string {
  return content.replace(/^↑ \[\[.*\]\].*\n\n?/, '');
}
