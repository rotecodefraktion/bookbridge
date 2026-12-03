import { describe, it, expect } from 'vitest';
import { markdownToHtml, ReverseConversionContext } from './md-to-html';

const defaultContext: ReverseConversionContext = {
  baseUrl: 'http://bookstack.local:6875',
  titleToPath: new Map(),
  assetToUrl: new Map(),
};

describe('markdownToHtml', () => {
  it('converts heading', () => {
    const result = markdownToHtml('## My Title', defaultContext);
    expect(result).toContain('<h2>My Title</h2>');
  });

  it('converts bold', () => {
    const result = markdownToHtml('**bold**', defaultContext);
    expect(result).toContain('<strong>bold</strong>');
  });

  it('converts italic', () => {
    const result = markdownToHtml('*italic*', defaultContext);
    expect(result).toContain('<em>italic</em>');
  });

  it('converts inline code', () => {
    const result = markdownToHtml('use `code` here', defaultContext);
    expect(result).toContain('<code>code</code>');
  });

  it('converts fenced code block', () => {
    const md = '```typescript\nconst x = 1;\n```';
    const result = markdownToHtml(md, defaultContext);
    expect(result).toContain('<pre><code class="language-typescript">');
    expect(result).toContain('const x = 1;');
  });

  it('converts link', () => {
    const result = markdownToHtml('[Guide](https://example.com)', defaultContext);
    expect(result).toContain('<a href="https://example.com">Guide</a>');
  });

  it('converts image', () => {
    const result = markdownToHtml('![alt](https://example.com/img.png)', defaultContext);
    expect(result).toContain('<img src="https://example.com/img.png" alt="alt">');
  });

  it('converts callout to BookStack callout paragraph', () => {
    const md = '> [!danger]\n> Important warning';
    const result = markdownToHtml(md, defaultContext);
    expect(result).toContain('<p class="callout danger">');
    expect(result).toContain('Important warning');
  });

  describe('callout content', () => {
    it.each(['info', 'warning', 'danger', 'success'])(
      'renders bold and inline code inside a [!%s] callout',
      (type) => {
        const md = `> [!${type}]\n> Use **bold** and \`code\` here`;
        const result = markdownToHtml(md, defaultContext);
        expect(result).toBe(
          `<p class="callout ${type}">Use <strong>bold</strong> and <code>code</code> here</p>\n`,
        );
      },
    );

    it('renders italics and Markdown links inside a callout', () => {
      const md = '> [!info]\n> See *the* [Guide](https://example.com)';
      const result = markdownToHtml(md, defaultContext);
      expect(result).toContain(
        '<p class="callout info">See <em>the</em> <a href="https://example.com">Guide</a></p>',
      );
    });

    it('resolves wikilinks inside a callout', () => {
      const ctx: ReverseConversionContext = {
        ...defaultContext,
        titleToPath: new Map([['My Page', '/link/42']]),
      };
      const result = markdownToHtml('> [!success]\n> Read [[My Page]] first', ctx);
      expect(result).toContain(
        '<p class="callout success">Read <a href="http://bookstack.local:6875/link/42">My Page</a> first</p>',
      );
    });

    it('does not leave raw Markdown or placeholders in the output', () => {
      const md = '> [!warning]\n> **Exam tip:** `aws s3 ls` is read-only';
      const result = markdownToHtml(md, defaultContext);
      expect(result).not.toContain('**');
      expect(result).not.toContain('`');
      expect(result).not.toContain('BBCALLOUT');
    });

    it('joins the paragraphs of a multi-paragraph callout with <br><br>', () => {
      const md = '> [!info]\n> First **one**\n>\n> Second one';
      const result = markdownToHtml(md, defaultContext);
      expect(result).toBe(
        '<p class="callout info">First <strong>one</strong><br><br>Second one</p>\n',
      );
    });

    it('keeps the content around callouts and handles several callouts', () => {
      const md = [
        'Intro **text**',
        '> [!info]',
        '> First',
        '',
        'Middle',
        '',
        '> [!danger]',
        '> Second `x`',
        '',
        'Outro',
      ].join('\n');
      const result = markdownToHtml(md, defaultContext);
      expect(result).toBe(
        '<p>Intro <strong>text</strong></p>\n' +
          '<p class="callout info">First</p>\n' +
          '<p>Middle</p>\n' +
          '<p class="callout danger">Second <code>x</code></p>\n' +
          '<p>Outro</p>\n',
      );
    });

    it('leaves other blockquotes untouched', () => {
      const result = markdownToHtml('> just a **quote**', defaultContext);
      expect(result).toContain('<blockquote>');
      expect(result).toContain('<strong>quote</strong>');
      expect(result).not.toContain('callout');
    });
  });

  it('converts wikilink to HTML anchor when in map', () => {
    const ctx: ReverseConversionContext = {
      baseUrl: 'http://bookstack.local:6875',
      titleToPath: new Map([['My Page', '/link/42']]),
      assetToUrl: new Map(),
    };
    const result = markdownToHtml('See [[My Page]]', ctx);
    expect(result).toContain('<a href="http://bookstack.local:6875/link/42">My Page</a>');
  });

  it('returns empty for empty input', () => {
    expect(markdownToHtml('', defaultContext)).toBe('');
    expect(markdownToHtml('   ', defaultContext)).toBe('');
  });

  describe('YouTube embed', () => {
    it('converts YouTube thumbnail link to iframe', () => {
      const md = '[![YouTube](https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg)](https://www.youtube.com/watch?v=dQw4w9WgXcQ)';
      const result = markdownToHtml(md, defaultContext);
      expect(result).toContain('youtube.com/embed/dQw4w9WgXcQ');
      expect(result).toContain('<iframe');
    });

    it('converts bare YouTube URL to iframe', () => {
      const md = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
      const result = markdownToHtml(md, defaultContext);
      expect(result).toContain('youtube.com/embed/dQw4w9WgXcQ');
      expect(result).toContain('<iframe');
    });

    it('converts youtu.be short URL to iframe', () => {
      const md = 'https://youtu.be/dQw4w9WgXcQ';
      const result = markdownToHtml(md, defaultContext);
      expect(result).toContain('youtube.com/embed/dQw4w9WgXcQ');
      expect(result).toContain('<iframe');
    });

    it('preserves YouTube iframes in stripDangerousTags', () => {
      const md = '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" width="560" height="315"></iframe>';
      const result = markdownToHtml(md, defaultContext);
      expect(result).toContain('<iframe');
      expect(result).toContain('youtube.com/embed/dQw4w9WgXcQ');
    });
  });

  describe('XSS prevention', () => {
    it('strips script tags from output', () => {
      const md = 'Hello <script>alert("xss")</script> world';
      const result = markdownToHtml(md, defaultContext);
      expect(result).not.toContain('<script');
      expect(result).not.toContain('alert');
    });

    it('strips iframe tags from output', () => {
      const md = 'Hello <iframe src="https://evil.com"></iframe> world';
      const result = markdownToHtml(md, defaultContext);
      expect(result).not.toContain('<iframe');
    });

    it('strips self-closing dangerous tags', () => {
      const md = 'Hello <embed src="evil.swf"/> world';
      const result = markdownToHtml(md, defaultContext);
      expect(result).not.toContain('<embed');
    });

    it('strips object tags from output', () => {
      const md = 'Hello <object data="evil.swf"></object> world';
      const result = markdownToHtml(md, defaultContext);
      expect(result).not.toContain('<object');
    });
  });

  describe('draw.io diagrams', () => {
    it('converts draw.io thumbnail to HTML comment on push', () => {
      const md = '[![draw.io: diagram](BookStack/Attachments/gallery/drawing.png)](http://bookstack.local:6875/link/281)';
      const result = markdownToHtml(md, defaultContext);
      expect(result).toContain('<!-- BookBridge: draw.io diagram 281 preserved -->');
      expect(result).not.toContain('draw.io:');
    });
  });
});
