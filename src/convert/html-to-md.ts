import TurndownService from 'turndown';
import { gfm } from '@joplin/turndown-plugin-gfm';
import { OBSIDIAN_EMBED_ALT_PREFIX, UNRESOLVED_WIKILINK_PARAM } from './md-to-html';

export interface ConversionContext {
  baseUrl: string;
  /**
   * Map of BookStack page slug → local vault page title (for internal link rewriting).
   * Page IDs are stored too, under the key `id:<pageId>`, to resolve `/link/<id>` URLs.
   */
  slugToTitle: Map<string, string>;
}

/** Key used in ConversionContext.slugToTitle for page-ID lookups. */
export function pageIdKey(id: number | string): string {
  return `id:${id}`;
}

export function createTurndownService(context: ConversionContext): TurndownService {
  const turndown = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*',
  });

  turndown.use(gfm);

  addYouTubeRule(turndown);
  addCalloutRule(turndown);
  addCodeBlockRule(turndown);
  addDetailsSummaryRule(turndown);
  addCompactListItemRule(turndown);
  addLinkedImageRule(turndown);
  addObsidianEmbedRule(turndown);
  addInternalLinkRule(turndown, context);
  addDrawingRule(turndown, context);
  addComplexTableWarningRule(turndown);

  return turndown;
}

export function htmlToMarkdown(html: string, context: ConversionContext): string {
  if (!html || !html.trim()) return '';

  const turndown = createTurndownService(context);

  try {
    return turndown.turndown(html);
  } catch (error) {
    // Fallback: embed as HTML code block
    const message = error instanceof Error ? error.message : String(error);
    return [
      '<!-- BookBridge: Konvertierung fehlgeschlagen -->',
      `<!-- Error: ${message} -->`,
      '```html',
      html,
      '```',
    ].join('\n');
  }
}

/** YouTube iframes → Markdown thumbnail links */
function addYouTubeRule(turndown: TurndownService): void {
  turndown.addRule('youtube-embed', {
    filter: (node: HTMLElement) => {
      if (node.nodeName !== 'IFRAME') return false;
      const src = node.getAttribute('src') || '';
      return /youtube\.com\/embed\/|youtube-nocookie\.com\/embed\//.test(src);
    },
    replacement: (_content: string, node: Node) => {
      const el = node as HTMLElement;
      const src = el.getAttribute('src') || '';
      const videoId = src.match(/embed\/([^?&#]+)/)?.[1];
      if (!videoId) return '';
      return `\n[![YouTube](https://img.youtube.com/vi/${videoId}/maxresdefault.jpg)](https://www.youtube.com/watch?v=${videoId})\n`;
    },
  });
}

/** BookStack Callouts → Obsidian Callouts (or inline if inside a table) */
function addCalloutRule(turndown: TurndownService): void {
  turndown.addRule('bookstack-callout', {
    filter: (node: HTMLElement) => {
      return (
        node.nodeName === 'P' &&
        node.classList.contains('callout') &&
        hasCalloutType(node)
      );
    },
    replacement: (content: string, node: Node) => {
      const el = node as HTMLElement;
      const type = getCalloutType(el);
      const text = content.trim();

      // Inside a table cell: callout block syntax doesn't work, use inline badge
      if (isInsideTable(el)) {
        const emoji = calloutEmoji(type);
        return text ? `${emoji} ${text}` : emoji;
      }

      const lines = text.split('\n');
      const body = lines.map((line) => `> ${line}`).join('\n');
      return `\n> [!${type}]\n${body}\n\n`;
    },
  });
}

function isInsideTable(node: HTMLElement): boolean {
  let current: HTMLElement | null = node.parentElement;
  while (current) {
    if (current.nodeName === 'TD' || current.nodeName === 'TH') return true;
    current = current.parentElement;
  }
  return false;
}

function calloutEmoji(type: string): string {
  switch (type) {
    case 'danger': return '🔴';
    case 'warning': return '🟡';
    case 'success': return '🟢';
    case 'info': return '🔵';
    default: return '🔵';
  }
}

function hasCalloutType(node: HTMLElement): boolean {
  return (
    node.classList.contains('info') ||
    node.classList.contains('warning') ||
    node.classList.contains('danger') ||
    node.classList.contains('success')
  );
}

function getCalloutType(node: HTMLElement): string {
  if (node.classList.contains('warning')) return 'warning';
  if (node.classList.contains('danger')) return 'danger';
  if (node.classList.contains('success')) return 'success';
  return 'info';
}

/** Code blocks with language preservation */
function addCodeBlockRule(turndown: TurndownService): void {
  turndown.addRule('fenced-code-with-language', {
    filter: (node: HTMLElement) => {
      return (
        node.nodeName === 'PRE' &&
        node.firstChild !== null &&
        (node.firstChild as HTMLElement).nodeName === 'CODE'
      );
    },
    replacement: (_content: string, node: Node) => {
      const codeEl = (node as HTMLElement).querySelector('code');
      if (!codeEl) return _content;

      const code = codeEl.textContent || '';
      const lang = extractLanguage(codeEl);
      const fence = code.includes('```') ? '````' : '```';

      return `\n${fence}${lang}\n${code.replace(/\n$/, '')}\n${fence}\n\n`;
    },
  });
}

function extractLanguage(codeEl: HTMLElement): string {
  const className = codeEl.getAttribute('class') || '';
  const match = className.match(/language-(\w+)/);
  return match ? match[1] : '';
}

/**
 * Strip <a> wrappers around <img> tags.
 * BookStack wraps images in links (often to the image itself).
 * Without this rule, Turndown produces [![alt](src)](href) which is hard
 * to rewrite reliably with regex. This rule outputs just ![alt](src).
 */
function addLinkedImageRule(turndown: TurndownService): void {
  turndown.addRule('linked-image', {
    filter: (node: HTMLElement) => {
      if (node.nodeName !== 'A') return false;
      const children = node.childNodes;
      // Match <a> that contains exactly one <img> (possibly with whitespace text nodes)
      let imgCount = 0;
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child.nodeType === 1 && (child as HTMLElement).nodeName === 'IMG') {
          imgCount++;
        } else if (child.nodeType === 3 && (child.textContent || '').trim() !== '') {
          return false; // has meaningful text content besides the image
        }
      }
      return imgCount === 1;
    },
    replacement: (_content: string, node: Node) => {
      const el = node as HTMLElement;
      const img = el.querySelector('img');
      if (!img) return _content;

      const embed = obsidianEmbedFromImg(img);
      if (embed) return embed;

      const src = img.getAttribute('src') || '';
      const alt = img.getAttribute('alt') || '';
      return `![${alt}](${src})`;
    },
  });
}

/**
 * List items as Obsidian writes them (`- item`, `1. item`) instead of
 * Turndown's default `-   item`, so a pull does not reformat every list.
 */
function addCompactListItemRule(turndown: TurndownService): void {
  turndown.addRule('compact-list-item', {
    filter: 'li',
    replacement: (content: string, node: Node, options: TurndownService.Options) => {
      const el = node as HTMLElement;
      const parent = el.parentNode as HTMLElement | null;
      let prefix = `${options.bulletListMarker ?? '-'} `;
      if (parent && parent.nodeName === 'OL') {
        const start = parent.getAttribute('start');
        const index = Array.prototype.indexOf.call(parent.children, el);
        prefix = `${start ? Number(start) + index : index + 1}. `;
      }
      const indent = ' '.repeat(prefix.length);
      const body = content
        .replace(/^\n+/, '')
        .replace(/\n+$/, '\n')
        .replace(/\n/gm, `\n${indent}`);
      return prefix + body + (el.nextSibling && !/\n$/.test(body) ? '\n' : '');
    },
  });
}

/** `<img alt="obsidian-embed:x.png|250">` → `![[x.png|250]]`, otherwise null. */
function obsidianEmbedFromImg(img: Element): string | null {
  const alt = img.getAttribute('alt') || '';
  if (!alt.startsWith(OBSIDIAN_EMBED_ALT_PREFIX)) return null;
  const inner = alt.slice(OBSIDIAN_EMBED_ALT_PREFIX.length);
  if (!inner.trim()) return null;
  // Inside a table cell the gfm plugin escapes `|` itself.
  return `![[${inner}]]`;
}

/** Images pushed from Obsidian embeds → back to `![[...]]` */
function addObsidianEmbedRule(turndown: TurndownService): void {
  turndown.addRule('obsidian-embed', {
    filter: (node: HTMLElement) =>
      node.nodeName === 'IMG' &&
      (node.getAttribute('alt') || '').startsWith(OBSIDIAN_EMBED_ALT_PREFIX),
    replacement: (_content: string, node: Node) =>
      obsidianEmbedFromImg(node as HTMLElement) ?? '',
  });
}

/** BookStack <details><summary> → Obsidian foldable callouts */
function addDetailsSummaryRule(turndown: TurndownService): void {
  turndown.addRule('details-summary', {
    filter: (node: HTMLElement) => node.nodeName === 'DETAILS',
    replacement: (content: string, node: Node) => {
      const el = node as HTMLElement;
      const summaryEl = el.querySelector('summary');
      const title = summaryEl
        ? (summaryEl.textContent || '').trim()
        : 'Details';

      // Turndown already converted the summary as plain text at the start
      let body = content.trim();
      if (body.startsWith(title)) {
        body = body.substring(title.length).trim();
      }

      // Wrap in foldable callout (- = collapsed by default, like <details>)
      const lines = body.split('\n').map((l) => `> ${l}`).join('\n');
      return `\n> [!example]- ${title}\n${lines}\n\n`;
    },
  });
}

/** BookStack internal links → Obsidian wikilinks or full URLs */
function addInternalLinkRule(
  turndown: TurndownService,
  context: ConversionContext,
): void {
  turndown.addRule('internal-link', {
    filter: (node: HTMLElement) => {
      if (node.nodeName !== 'A') return false;
      const href = node.getAttribute('href') || '';
      const path = stripBase(href, context.baseUrl);
      if (path === null) return false;
      return (
        path.startsWith('/books/') ||
        /^\/link\/\d+/.test(path) ||
        isUnresolvedWikilink(path)
      );
    },
    replacement: (content: string, node: Node) => {
      const el = node as HTMLElement;
      const href = el.getAttribute('href') || '';
      const path = stripBase(href, context.baseUrl) ?? href;

      const wikilink = wikilinkFromPath(path, content, context);
      if (wikilink) return wikilink;

      // Not in mapping → keep as full URL
      const fullUrl = href.startsWith('/')
        ? `${context.baseUrl}${href}`
        : href;
      return `[${content}](${fullUrl})`;
    },
  });
}

/** Return the path part of an internal URL (relative or on baseUrl), else null. */
function stripBase(href: string, baseUrl: string): string | null {
  if (href.startsWith('/')) return href;
  if (baseUrl && href.startsWith(`${baseUrl}/`)) return href.slice(baseUrl.length);
  return null;
}

function isUnresolvedWikilink(path: string): boolean {
  return (
    path.startsWith('/search?') &&
    new RegExp(`[?&]${UNRESOLVED_WIKILINK_PARAM}=1(?:&|$)`).test(path)
  );
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
}

/** Build `[[Title]]`, `[[Title#Heading]]` or `[[Title|text]]` from an internal path. */
function wikilinkFromPath(
  path: string,
  content: string,
  context: ConversionContext,
): string | null {
  // Turndown escapes Markdown characters (e.g. `_` → `\_`); compare unescaped
  const text = content.trim().replace(/\\([\\`*_{}[\]()#+\-.!|~>])/g, '$1');

  // Link to a note that had no BookStack page when it was pushed
  if (isUnresolvedWikilink(path)) {
    const term = path.match(/[?&]term=([^&#]*)/);
    if (!term) return null;
    const target = safeDecode(term[1]);
    if (!target) return null;
    return text === '' || text === target ? `[[${target}]]` : `[[${target}|${content}]]`;
  }

  const [pathPart, rawHash] = splitHash(path);
  let title: string | undefined;

  const idMatch = pathPart.match(/^\/link\/(\d+)\/?$/);
  if (idMatch) {
    title = context.slugToTitle.get(pageIdKey(idMatch[1]));
  } else {
    const slug = extractPageSlug(pathPart);
    if (slug) title = context.slugToTitle.get(slug);
  }
  if (!title) return null;

  // BookStack's own heading anchors (#bkmrk-…) have no Obsidian equivalent
  const heading = rawHash && !rawHash.startsWith('bkmrk-') ? safeDecode(rawHash) : null;
  const target = heading ? `${title}#${heading}` : title;

  if (text === target || (text === '' && !heading)) return `[[${target}]]`;
  return `[[${target}|${content}]]`;
}

function splitHash(path: string): [string, string | null] {
  const index = path.indexOf('#');
  if (index === -1) return [path, null];
  return [path.slice(0, index), path.slice(index + 1)];
}

function extractPageSlug(href: string): string | null {
  // Pattern: /books/{book-slug}/page/{page-slug}
  const match = href.match(/\/books\/[^/]+\/page\/([^/?#]+)/);
  return match ? match[1] : null;
}

/** BookStack Drawings → Clickable PNG thumbnail with edit link */
function addDrawingRule(
  turndown: TurndownService,
  context: ConversionContext,
): void {
  turndown.addRule('bookstack-drawing', {
    filter: (node: HTMLElement) => {
      return (
        node.nodeName === 'DIV' &&
        (node.classList.contains('drawing-manager') ||
          node.hasAttribute('drawio-diagram'))
      );
    },
    replacement: (_content: string, node: Node) => {
      const el = node as HTMLElement;
      const drawingId = el.getAttribute('drawio-diagram') || '';
      const img = el.querySelector('img');
      const imgSrc = img ? (img.getAttribute('src') || '') : '';
      const imgAlt = img ? (img.getAttribute('alt') || 'draw.io diagram') : 'draw.io diagram';

      const editLink = drawingId
        ? `${context.baseUrl}/link/${drawingId}`
        : context.baseUrl;

      if (imgSrc) {
        // Clickable PNG preview with link to BookStack editor
        return `\n[![draw.io: ${imgAlt}](${imgSrc})](${editLink})\n`;
      }

      // Fallback: no image available
      return `\n[draw.io Zeichnung bearbeiten](${editLink})\n`;
    },
  });
}

/** Warn about complex tables with colspan/rowspan */
function addComplexTableWarningRule(turndown: TurndownService): void {
  turndown.addRule('complex-table-warning', {
    filter: (node: HTMLElement) => {
      if (node.nodeName !== 'TABLE') return false;
      const cells = node.querySelectorAll('td, th');
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        if (
          (cell.getAttribute('colspan') && cell.getAttribute('colspan') !== '1') ||
          (cell.getAttribute('rowspan') && cell.getAttribute('rowspan') !== '1')
        ) {
          return true;
        }
      }
      return false;
    },
    replacement: (content: string) => {
      return `\n<!-- BookBridge: Tabelle enthält Colspan/Rowspan — Layout kann abweichen -->\n${content}\n`;
    },
  });
}
