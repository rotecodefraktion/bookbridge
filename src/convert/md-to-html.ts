import { marked } from 'marked';

export interface ReverseConversionContext {
  baseUrl: string;
  /** Map of local page title → BookStack page path (for wikilink rewriting) */
  titleToPath: Map<string, string>;
  /** Map of local asset path → BookStack image URL */
  assetToUrl: Map<string, string>;
  /**
   * Map of Obsidian embed target (as written inside `![[...]]`, before the
   * first `|`) → BookStack image URL. Filled by push after uploading the
   * resolved vault file.
   */
  embedToUrl?: Map<string, string>;
}

/**
 * Marker stored in the `alt` attribute of images that come from an Obsidian
 * embed (`![[file.png|250]]`). Pull uses it to restore the original embed.
 */
export const OBSIDIAN_EMBED_ALT_PREFIX = 'obsidian-embed:';

/** Query parameter marking links to notes that do not exist in BookStack (yet). */
export const UNRESOLVED_WIKILINK_PARAM = 'bbwl';

const IMAGE_EXTENSIONS = /\.(png|jpe?g|gif|svg|webp|bmp|avif)$/i;

export function isImageTarget(target: string): boolean {
  return IMAGE_EXTENSIONS.test(target.trim());
}

/**
 * Split the inside of a wikilink/embed into target and display/options.
 * Handles the escaped pipe used inside Markdown tables (`[[A\|b]]`).
 */
export function splitWikilinkInner(inner: string): { target: string; rest: string | null } {
  const idx = inner.search(/\\?\|/);
  if (idx === -1) return { target: inner.trim(), rest: null };
  const pipeLen = inner[idx] === '\\' ? 2 : 1;
  return {
    target: inner.slice(0, idx).trim(),
    rest: inner.slice(idx + pipeLen),
  };
}

/** Case-insensitive lookup of a note title, matching Obsidian's link resolution. */
export function lookupTitle(map: Map<string, string>, title: string): string | undefined {
  const direct = map.get(title);
  if (direct) return direct;
  const lower = title.toLowerCase();
  for (const [key, value] of map) {
    if (key.toLowerCase() === lower) return value;
  }
  return undefined;
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Convert Obsidian Markdown to BookStack-compatible HTML.
 * Pre-processes callouts, wikilinks, and local images, then uses
 * the marked library for robust Markdown → HTML conversion.
 */
export function markdownToHtml(
  markdown: string,
  context: ReverseConversionContext,
): string {
  if (!markdown || !markdown.trim()) return '';

  let html = markdown;

  // Pre-process: Obsidian callouts → BookStack callouts
  html = convertCallouts(html);

  // Pre-process: Obsidian image embeds → <img> (must run before wikilinks,
  // because `![[x.png]]` contains `[[x.png]]`)
  html = convertEmbeds(html, context);

  // Pre-process: Wikilinks → HTML links
  html = convertWikilinks(html, context);

  // Pre-process: Local image paths → BookStack URLs
  html = convertLocalImages(html, context);

  // Pre-process: draw.io thumbnail links → HTML comments (preserve drawings)
  html = convertDrawioLinks(html);

  // Pre-process: YouTube thumbnail links and bare URLs → iframes
  html = convertYouTubeLinks(html);

  // Convert markdown to HTML using basic rules
  html = convertBasicMarkdown(html);

  // Post-process: callout markers → BookStack callout paragraphs
  html = finalizeCallouts(html);

  // Security: strip dangerous tags for defense-in-depth
  html = stripDangerousTags(html);

  return html;
}

/**
 * Placeholder paragraphs that wrap the body of a callout while the Markdown is
 * converted. Plain letters only, so marked emits them unchanged as `<p>…</p>`.
 * Keep them in sync with the pattern in {@link finalizeCallouts}.
 */
const calloutStart = (type: string): string => `BBCALLOUTSTART${type}BB`;
const CALLOUT_END = 'BBCALLOUTENDBB';

/**
 * Obsidian callouts, step 1 of 2: replace the `> [!type]` block with its body
 * framed by placeholder paragraphs.
 *
 * The body is left as Markdown on purpose. It then goes through the same
 * pipeline as the rest of the page (wikilinks, embeds, marked), so bold,
 * italics, inline code and links inside a callout become HTML. Wrapping the
 * raw body in `<p class="callout">` here would turn it into an HTML block,
 * which marked does not parse: BookStack would store the literal `**` and
 * backticks, and the next pull would escape them as `\*\*` and `` \` ``.
 * {@link finalizeCallouts} turns the framed HTML into the callout paragraph.
 */
function convertCallouts(md: string): string {
  // Match > [!type]\n> content lines
  const calloutRegex = /^> \[!(info|warning|danger|success)\]\s*\n((?:^>.*\n?)*)/gm;

  return md.replace(calloutRegex, (_match, type: string, body: string) => {
    const content = body
      .split('\n')
      .map((line: string) => line.replace(/^>\s?/, ''))
      .join('\n')
      .trim();
    return `\n${calloutStart(type)}\n\n${content}\n\n${CALLOUT_END}\n\n`;
  });
}

/**
 * Obsidian callouts, step 2 of 2: turn the HTML between the placeholder
 * paragraphs into one BookStack callout `<p class="callout type">`.
 * BookStack callouts are a single paragraph, so the paragraphs of a
 * multi-paragraph callout are joined with a blank line (`<br><br>`).
 */
function finalizeCallouts(html: string): string {
  const framed =
    /<p>BBCALLOUTSTART(info|warning|danger|success)BB<\/p>\s*([\s\S]*?)\s*<p>BBCALLOUTENDBB<\/p>\n?/g;
  return html.replace(framed, (_match, type: string, inner: string) => {
    const body = inner
      .trim()
      .replace(/<\/p>\s*<p>/g, '<br><br>')
      .replace(/^<p>/, '')
      .replace(/<\/p>$/, '');
    return `<p class="callout ${type}">${body}</p>\n`;
  });
}

/**
 * Obsidian image embeds → <img>.
 * `![[00001.png | center | 250]]` becomes
 * `<img src="…" alt="obsidian-embed:00001.png | center | 250" width="250" class="align-center">`.
 * The original embed text is kept in `alt` so pull can restore it verbatim.
 * Non-image embeds (note transclusions) are left for convertWikilinks, which
 * keeps the leading `!` so the embed survives a round trip.
 */
function convertEmbeds(md: string, context: ReverseConversionContext): string {
  return md.replace(/!\[\[([^\]]+)\]\]/g, (match, inner: string) => {
    const { target, rest } = splitWikilinkInner(inner);
    if (!isImageTarget(target)) return match;

    const url = context.embedToUrl?.get(target);
    if (!url) return match; // not uploaded → leave untouched

    const options = (rest ?? '').split('|').map((o) => o.trim()).filter(Boolean);
    let width: string | null = null;
    let height: string | null = null;
    let align: string | null = null;
    for (const option of options) {
      const size = option.match(/^(\d+)(?:x(\d+))?$/);
      if (size) {
        width = size[1];
        height = size[2] ?? null;
      } else if (/^(left|right|center)$/i.test(option)) {
        align = option.toLowerCase();
      }
    }

    const attrs = [
      `src="${escapeAttr(url)}"`,
      `alt="${escapeAttr(OBSIDIAN_EMBED_ALT_PREFIX + inner.replace(/\\\|/g, '|'))}"`,
    ];
    if (width) attrs.push(`width="${width}"`);
    if (height) attrs.push(`height="${height}"`);
    if (align) attrs.push(`class="align-${align}"`);
    return `<img ${attrs.join(' ')}>`;
  });
}

/** Obsidian Wikilinks → HTML anchor tags */
function convertWikilinks(
  md: string,
  context: ReverseConversionContext,
): string {
  // [[Target]], [[Target|Display]], [[Target#Heading]], [[A\|b]] (inside tables)
  return md.replace(/\[\[([^\]]+)\]\]/g, (_match, inner: string) => {
    const { target, rest } = splitWikilinkInner(inner);
    const hashIndex = target.indexOf('#');
    const notePart = hashIndex === -1 ? target : target.slice(0, hashIndex);
    const heading = hashIndex === -1 ? null : target.slice(hashIndex + 1);

    // [[folder/Note.md]] → "Note"
    const title = (notePart.split('/').pop() ?? notePart).replace(/\.md$/i, '').trim();
    const linkText = rest !== null && rest.trim() !== '' ? rest : target;

    const path = title ? lookupTitle(context.titleToPath, title) : undefined;
    if (path) {
      const anchor = heading ? `#${encodeURIComponent(heading)}` : '';
      return `<a href="${context.baseUrl}${path}${anchor}">${linkText}</a>`;
    }

    // No BookStack page (yet): link to a BookStack search for the target and
    // mark it, so pull can turn it back into the same wikilink.
    const href =
      `${context.baseUrl}/search?term=${encodeURIComponent(target)}` +
      `&${UNRESOLVED_WIKILINK_PARAM}=1`;
    return `<a href="${href}">${linkText}</a>`;
  });
}

/** Local image paths → BookStack image URLs */
function convertLocalImages(
  md: string,
  context: ReverseConversionContext,
): string {
  // ![alt](local/path.png)
  return md.replace(
    /!\[([^\]]*)\]\(([^)]+)\)/g,
    (_match, alt: string, src: string) => {
      const bookstackUrl = context.assetToUrl.get(src);
      if (bookstackUrl) {
        return `![${alt}](${bookstackUrl})`;
      }
      return _match; // keep original if no mapping
    },
  );
}

/** draw.io thumbnail links → HTML comments (preserve drawings in BookStack) */
function convertDrawioLinks(md: string): string {
  // [![draw.io: alt](local-path)](baseUrl/link/ID) → HTML comment
  const drawioRegex = /\[!\[draw\.io: ([^\]]*)\]\([^)]+\)\]\(([^)]*\/link\/(\d+))\)/g;
  return md.replace(drawioRegex, (_match, _alt: string, _link: string, id: string) => {
    return `<!-- BookBridge: draw.io diagram ${id} preserved -->`;
  });
}

/** YouTube thumbnail links and bare URLs → iframe embeds */
function convertYouTubeLinks(md: string): string {
  // Convert thumbnail links: [![YouTube](thumbnail)](youtube-url) → iframe
  md = md.replace(
    /\[!\[YouTube\]\(https:\/\/img\.youtube\.com\/vi\/([^/]+)\/[^)]+\)\]\(https:\/\/www\.youtube\.com\/watch\?v=\1\)/g,
    '<iframe src="https://www.youtube.com/embed/$1" width="560" height="315" frameborder="0" allowfullscreen></iframe>',
  );

  // Convert bare YouTube URLs on their own line → iframe
  md = md.replace(
    /^(https:\/\/(?:www\.)?youtube\.com\/watch\?v=([a-zA-Z0-9_-]+).*)$/gm,
    '<iframe src="https://www.youtube.com/embed/$2" width="560" height="315" frameborder="0" allowfullscreen></iframe>',
  );

  // Convert youtu.be short URLs on their own line → iframe
  md = md.replace(
    /^(https:\/\/youtu\.be\/([a-zA-Z0-9_-]+).*)$/gm,
    '<iframe src="https://www.youtube.com/embed/$2" width="560" height="315" frameborder="0" allowfullscreen></iframe>',
  );

  return md;
}

/**
 * Convert Markdown to HTML using the marked library.
 * Replaces the previous regex-based approach for robust handling of
 * footnotes, definition lists, nested lists, and other edge cases.
 */
function convertBasicMarkdown(md: string): string {
  return marked.parse(md, { async: false }) as string;
}

/**
 * Strip dangerous HTML tags (script, iframe, object, embed, form, input)
 * for defense-in-depth. BookStack sanitizes server-side, but we prevent
 * dangerous content from being generated in the first place.
 * YouTube iframes are preserved as they are safe embedded content.
 */
function stripDangerousTags(html: string): string {
  // Protect YouTube iframes by replacing them with placeholders
  const youtubeIframes: string[] = [];
  let result = html.replace(
    /<iframe[^>]+src="https:\/\/(?:www\.)?(?:youtube\.com|youtube-nocookie\.com)\/embed\/[^"]*"[^>]*>[\s\S]*?<\/iframe>/gi,
    (match) => {
      youtubeIframes.push(match);
      return `__YOUTUBE_IFRAME_${youtubeIframes.length - 1}__`;
    },
  );

  // Strip dangerous tags
  result = result
    .replace(/<(script|iframe|object|embed|form|input)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed|form|input)[^>]*\/?>/gi, '');

  // Restore YouTube iframes
  for (let i = 0; i < youtubeIframes.length; i++) {
    result = result.replace(`__YOUTUBE_IFRAME_${i}__`, youtubeIframes[i]);
  }

  return result;
}
