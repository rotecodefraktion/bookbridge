import { describe, it, expect } from 'vitest';
import { markdownToHtml, ReverseConversionContext } from './md-to-html';
import { htmlToMarkdown, ConversionContext, pageIdKey } from './html-to-md';
import {
  extractFrontmatterBlock,
  normalizeObsidianTags,
  mergeTagsForPush,
  obsidianTagsFromRemote,
} from '../models/frontmatter';

const BASE = 'http://bookstack.local:6875';

const pushCtx: ReverseConversionContext = {
  baseUrl: BASE,
  titleToPath: new Map([
    ['EC2', '/link/40'],
    ['Bucket S3', '/link/41'],
    ['S3', '/link/41'], // alias added by push
    ['ASG', '/link/42'],
  ]),
  assetToUrl: new Map(),
  embedToUrl: new Map([['00001.png', `${BASE}/uploads/images/gallery/2026-11/00001.png`]]),
};

const pullCtx: ConversionContext = {
  baseUrl: BASE,
  slugToTitle: new Map([
    [pageIdKey(40), 'EC2'],
    [pageIdKey(41), 'Bucket S3'],
    [pageIdKey(42), 'ASG'],
    ['ec2', 'EC2'],
  ]),
};

function roundTrip(md: string): string {
  return htmlToMarkdown(markdownToHtml(md, pushCtx), pullCtx).trim();
}

describe('push: wikilinks', () => {
  it('links mapped notes by ID', () => {
    expect(markdownToHtml('See [[EC2]]', pushCtx)).toContain(`<a href="${BASE}/link/40">EC2</a>`);
  });

  it('resolves case-insensitively', () => {
    expect(markdownToHtml('[[ec2]]', pushCtx)).toContain(`${BASE}/link/40`);
  });

  it('keeps headings in the anchor', () => {
    expect(markdownToHtml('[[EC2#Spot Instances]]', pushCtx)).toContain(
      `${BASE}/link/40#Spot%20Instances`,
    );
  });

  it('handles escaped pipe from tables', () => {
    const html = markdownToHtml('| a |\n| --- |\n| [[ASG\\|Auto Scaling]] |', pushCtx);
    expect(html).toContain(`<a href="${BASE}/link/42">Auto Scaling</a>`);
  });

  it('strips folders and .md from the target', () => {
    expect(markdownToHtml('[[Compute/EC2.md|instances]]', pushCtx)).toContain(
      `<a href="${BASE}/link/40">instances</a>`,
    );
  });

  it('keeps unknown notes as marked search links instead of plain text', () => {
    const html = markdownToHtml('[[Athena|Amazon Athena]]', pushCtx);
    expect(html).toContain(`${BASE}/search?term=Athena&bbwl=1`);
    expect(html).toContain('>Amazon Athena</a>');
  });
});

describe('push: image embeds', () => {
  it('turns an embed into an img with size, alignment and marker', () => {
    const html = markdownToHtml('![[00001.png | center | 250 ]]', pushCtx);
    expect(html).toContain(`src="${BASE}/uploads/images/gallery/2026-11/00001.png"`);
    expect(html).toContain('alt="obsidian-embed:00001.png | center | 250 "');
    expect(html).toContain('width="250"');
    expect(html).toContain('class="align-center"');
    expect(html).not.toContain('[[');
  });

  it('keeps embeds that were not uploaded recoverable on pull', () => {
    // Falls back to "!" + marked search link, which pull turns back into the embed
    expect(markdownToHtml('![[missing.png]]', pushCtx)).toContain('bbwl=1');
    expect(roundTrip('![[missing.png]]')).toBe('![[missing.png]]');
  });
});

describe('pull: links back to wikilinks', () => {
  it('converts /link/<id> URLs', () => {
    expect(htmlToMarkdown(`<p><a href="${BASE}/link/40">EC2</a></p>`, pullCtx).trim()).toBe('[[EC2]]');
  });

  it('converts relative /link/<id> URLs with display text', () => {
    expect(htmlToMarkdown('<p><a href="/link/41">Amazon S3</a></p>', pullCtx).trim()).toBe(
      '[[Bucket S3|Amazon S3]]',
    );
  });

  it('drops BookStack bkmrk anchors on slug links', () => {
    const html = `<p><a href="${BASE}/books/aws/page/ec2#bkmrk-intro">EC2</a></p>`;
    expect(htmlToMarkdown(html, pullCtx).trim()).toBe('[[EC2]]');
  });

  it('leaves links to unknown pages as URLs', () => {
    const html = `<p><a href="${BASE}/link/999">Other</a></p>`;
    expect(htmlToMarkdown(html, pullCtx).trim()).toBe(`[Other](${BASE}/link/999)`);
  });

  it('does not touch normal BookStack search links', () => {
    const html = `<p><a href="${BASE}/search?term=foo">foo</a></p>`;
    expect(htmlToMarkdown(html, pullCtx).trim()).toBe(`[foo](${BASE}/search?term=foo)`);
  });
});

describe('round trip Obsidian → BookStack → Obsidian', () => {
  const cases = [
    '[[EC2]]',
    '[[EC2|EC2 instances]]',
    '[[EC2#Spot Instances]]',
    '[[EC2#Spot Instances|spot]]',
    '[[Athena]]',
    '[[Athena|Amazon Athena]]',
    '[[Main board - Topics.canvas|Full overview, sorted here]]',
    '![[00001.png | center | 250 ]]',
  ];
  for (const md of cases) {
    it(`keeps ${md}`, () => {
      expect(roundTrip(md)).toBe(md);
    });
  }

  it('resolves an alias to the note but keeps the visible text', () => {
    expect(roundTrip('[[S3]]')).toBe('[[Bucket S3|S3]]');
  });

  it('keeps wikilinks with display text inside tables', () => {
    const md = '| Service |\n| --- |\n| [[ASG\\|Auto Scaling]] |';
    expect(roundTrip(md)).toContain('[[ASG\\|Auto Scaling]]');
  });

  it('keeps a list of links', () => {
    const md = '- [[EC2]] and [[Bucket S3|S3]]';
    expect(roundTrip(md)).toBe(md);
  });

  it('keeps Obsidian list formatting, including nested and ordered lists', () => {
    const md = '- one\n    - nested\n- two\n\n1. first\n2. second';
    expect(roundTrip(md)).toBe('- one\n  - nested\n- two\n\n1. first\n2. second');
  });

  it('keeps bold, inline code and links inside callouts without escaping them', () => {
    const md = '> [!warning]\n> **Exam tip:** run `aws s3 ls` and see [[EC2]]';
    const result = roundTrip(md);
    expect(result).toBe(md);
    // Before the fix the raw Markdown reached BookStack and came back escaped.
    expect(result).not.toMatch(/\\[*`]/);
  });
});

describe('frontmatter helpers', () => {
  it('extracts the frontmatter block', () => {
    const content = '---\naliases:\n  - S3\ntags:\n  - Storage\n---\nBody';
    expect(extractFrontmatterBlock(content)).toBe('---\naliases:\n  - S3\ntags:\n  - Storage\n---\n');
    expect(extractFrontmatterBlock('No frontmatter')).toBe('');
  });

  it('normalizes Obsidian tags', () => {
    expect(normalizeObsidianTags(['#Compute', 'Database', 'Compute'])).toEqual(['Compute', 'Database']);
    expect(normalizeObsidianTags('a, b c')).toEqual(['a', 'b', 'c']);
    expect(normalizeObsidianTags(undefined)).toEqual([]);
  });

  it('keeps BookStack tags with a value when pushing', () => {
    expect(
      mergeTagsForPush(['Compute'], [
        { name: 'old', value: '' },
        { name: 'cloud', value: 'aws' },
      ]),
    ).toEqual([
      { name: 'Compute', value: '' },
      { name: 'cloud', value: 'aws' },
    ]);
  });

  it('reads only value-less BookStack tags as Obsidian tags', () => {
    expect(
      obsidianTagsFromRemote([
        { name: 'Compute', value: '' },
        { name: 'cloud', value: 'aws' },
        { name: 'content delivery', value: '' },
      ]),
    ).toEqual(['Compute', 'content-delivery']);
  });
});
