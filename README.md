<p align="center">
  <img src="assets/bookbridge-banner.svg" alt="BookBridge – Obsidian ⟷ BookStack Sync" width="100%">
</p>

# BookBridge

Obsidian community plugin for bidirectional sync between an Obsidian vault and a [BookStack](https://www.bookstackapp.com/) instance.

## Features

- **Pull Sync** — Download BookStack pages as Markdown into your vault
- **Push Sync** — Push local changes back to BookStack
- **Bidirectional Sync** — Automatically detect changes on both sides
- **Conflict Resolution** — Side-by-side diff view with manual resolution (Local/Remote/Skip)
- **Delete Sync** — Detect deleted pages and sync after user confirmation
- **Asset Download** — Save images and attachments locally, auto-rewrite URLs
- **HTML→Markdown Conversion** — BookStack callouts, code blocks, tables, internal links
- **Chapter Navigation** — Auto-generated index files and prev/next links
- **Image Upload** — Push local images to BookStack with de-duplication
- **Book Selection** — Sync individual or all books
- **Auto-Sync** — Optional automatic sync at a configurable interval
- **Obsidian Round Trip** — Wikilinks, image embeds, frontmatter, tags and list formatting survive a push and pull unchanged *(new in 1.2.0)*
- **Multilingual UI** — English, German, Italian, French and Spanish, detected automatically *(new in 1.2.0)*

## What's New in 1.2.0

Version 1.2.0 focuses on making a note look the same after it went Obsidian → BookStack → Obsidian, and on translating the plugin interface.

**Round trip**

- **Wikilinks** — `[[Note]]`, `[[Note|text]]`, `[[Note#Heading]]`, `[[folder/Note.md]]` and `[[Note\|text]]` inside tables are pushed as BookStack links and pulled back as the same wikilink. Titles resolve case-insensitively and through frontmatter `aliases`, like in Obsidian.
- **Links to notes not yet in BookStack** — instead of being reduced to plain text, they become a BookStack search link marked with `bbwl=1`, which pull turns back into the original wikilink.
- **Links between new pages** — when several new notes linking to each other are pushed together, a second pass updates their links once all pages exist.
- **Image embeds** — `![[image.png]]`, `![[image.png|250]]` and `![[image.png|center|250]]` are uploaded to the page gallery and shown with the given size and alignment. Pull restores the original embed.
- **Frontmatter** — pull keeps the note's own frontmatter (`aliases`, `tags`, `cssclasses`, …) and only updates the `bookstack_*` keys.
- **Tags** — frontmatter `tags` are synced with BookStack page tags. BookStack tags that carry a value (e.g. `cloud: aws`) are left untouched by a push.
- **Lists** — pulled lists use Obsidian's formatting (`- item`, `1. item`) instead of `-   item`, so unchanged notes no longer show a diff after a pull.

**Interface**

- **Languages** — the UI is available in English (default), German, Italian, French and Spanish. The new **Language** setting defaults to *Automatic*, which follows the Obsidian language and falls back to the operating system language. The insecure-connection warning, previously German only, is now translated as well.
- **HTTP warning** — the insecure-connection dialog is shown at most once per session (it used to pile up with auto sync while Obsidian was idle) and can be turned off with the new **Warn about insecure HTTP** setting.

## Installation

BookBridge is not in the Obsidian community plugin directory yet, so it is installed by hand. An installed plugin always consists of the same three files, whatever version you use:

```
{vault}/.obsidian/plugins/bookbridge/
├── main.js         # the whole plugin, including all translations
├── manifest.json
└── styles.css
```

`{vault}` is the folder of your vault. `.obsidian` is a hidden folder: enable "show hidden files" in your file manager if you do not see it.

### Option 1: From a GitHub release (recommended)

1. Open the [latest release](https://github.com/rotecodefraktion/bookbridge/releases/latest)
2. Under *Assets*, download `main.js`, `manifest.json` and `styles.css` (not the *Source code* archives, which do not contain a built `main.js`)
3. Create the folder `{vault}/.obsidian/plugins/bookbridge/`
4. Copy the three files into that folder, replacing older ones when updating
5. Restart Obsidian and enable **BookBridge** under *Settings → Community plugins*

### Option 2: From the source code (ZIP or git)

Use this to try a version that has not been released yet. It needs [Node.js](https://nodejs.org/) 18 or newer.

1. Get the source code, either:
   - as a ZIP: on the repository page click *Code → Download ZIP* (or download *Source code (zip)* from a release) and extract it, or
   - with git: `git clone https://github.com/rotecodefraktion/bookbridge.git`
2. Build the plugin in the extracted or cloned folder:

   ```bash
   cd bookbridge
   npm install
   npm run build
   ```

   This creates `main.js` next to `manifest.json` and `styles.css`.
3. Copy `main.js`, `manifest.json` and `styles.css` into `{vault}/.obsidian/plugins/bookbridge/` (create the folder if needed). The other files and folders (`src/`, `node_modules/`, …) are not needed in the vault.
4. Restart Obsidian and enable **BookBridge** under *Settings → Community plugins*

### Updating

Replace the three files in `{vault}/.obsidian/plugins/bookbridge/` with the new ones and restart Obsidian. Your settings are stored in `data.json` in the same folder and are kept.

## Configuration

1. Open plugin settings under *Settings → BookBridge*
2. Enter your **BookStack URL** (e.g. `https://books.example.com`)
3. Create an API token in BookStack under *Settings → API Tokens*
4. Enter **Token ID** and **Token Secret**
5. Click **Test** to verify the connection
6. Optional: Click **Load Books** to configure book selection

### Settings

| Setting | Default | Description |
|---------|---------|-------------|
| Language | Automatic | UI language: Automatic (Obsidian, then OS language), English, Deutsch, Italiano, Français, Español |
| BookStack URL | — | Base URL of your BookStack instance |
| Warn about insecure HTTP | On | Ask before connecting to a non-local `http://` URL (asked once per session) |
| API Token ID / Secret | — | BookStack API token |
| Sync Folder | `BookStack` | Vault folder for synced content |
| Sync Mode | Bidirectional | Pull only, Push only, or Bidirectional |
| Conflict Strategy | Ask | Ask (show diff), Local wins, Remote wins |
| Download Assets | On | Download images and attachments locally |
| Asset Folder | `Attachments` | Subfolder for downloaded assets |
| Auto Sync | Off | Automatic sync |
| Auto Sync Interval | 30 min | Interval between automatic syncs |
| Book Selection | All | Choose which books to sync |

## Usage

### Commands

| Command | Description |
|---------|-------------|
| **Sync with BookStack** | Bidirectional sync of all selected books |
| **Pull from BookStack** | Download only (BookStack → Obsidian) |
| **Push to BookStack** | Upload only (Obsidian → BookStack) |
| **Sync book...** | Bidirectional sync of a single book (fuzzy search) |
| **Pull book...** | Download a single book (fuzzy search) |
| **Push book...** | Upload a single book (fuzzy search) |

You can also trigger a sync via the **Ribbon Icon** (book icon in the sidebar).

### Vault Structure

```
BookStack/
├── Attachments/
│   ├── gallery/          # Images
│   └── attachments/      # PDFs and other attachments
├── Book A/
│   ├── _index.md         # Book overview with links to chapters
│   ├── Page 1.md
│   └── Chapter X/
│       ├── _index.md     # Chapter overview with links to pages
│       └── Page 2.md
└── Book B/
    ├── _index.md
    └── Page 3.md
```

### Frontmatter

Every synced file automatically receives frontmatter metadata. Any other keys you add (`aliases`, `tags`, `cssclasses`, …) are kept when the page is pulled again:

```yaml
---
bookstack_id: 42
bookstack_type: page
bookstack_updated_at: "2026-04-03T10:00:00Z"
bookstack_book_id: 5
bookstack_chapter_id: 12
---
```

### Navigation

Every synced page includes a navigation line linking to the parent chapter/book and prev/next pages:

```
↑ [[Chapter/_index|Chapter Name]] · ← [[Previous Page]] · → [[Next Page]]
```

Index files (`_index.md`) are generated for each book and chapter, providing a table of contents with wikilinks to all pages.

### Conflicts

When a page has been changed both locally and in BookStack:

- **Ask** (default): A modal shows both versions side by side. You decide: *Keep Local*, *Keep Remote*, or *Skip*.
- **Local wins**: The local version is automatically pushed to BookStack.
- **Remote wins**: The BookStack version overwrites the local file.

For multiple simultaneous conflicts, a batch modal appears with per-file options.

### Deletions

Deleted pages are detected and presented to the user for confirmation — nothing is ever deleted automatically. Options per file:

- **Delete** — Delete on the other side as well
- **Keep (unlink)** — Keep the file/page but remove it from sync
- **Skip** — Do nothing

## Conversion

### BookStack → Obsidian (HTML → Markdown)

- BookStack callouts (`info`, `warning`, `danger`, `success`) → Obsidian callouts (`> [!info]`)
- Code blocks with syntax highlighting are preserved
- Internal BookStack links (`/books/…/page/…` and `/link/<id>`) → Obsidian `[[Wikilinks]]` (if target page is synced), including `[[Page#Heading]]`
- Images pushed from Obsidian embeds → the original `![[image.png|250]]` embed
- Value-less BookStack page tags → frontmatter `tags`
- Lists in Obsidian style (`- item`, `1. item`)
- BookStack drawings → Placeholder with link to original
- Tables with colspan/rowspan → Markdown table with warning comment
- GFM: Tables, strikethrough, task lists

### Obsidian → BookStack (Markdown → HTML)

- Full Markdown support via `marked` library (tables, footnotes, nested lists, etc.)
- Obsidian callouts → BookStack callout classes
- Wikilinks → BookStack internal links (`/link/<id>`), with heading anchors, aliases and case-insensitive titles; links to notes without a page become marked search links
- Image embeds (`![[image.png|center|250]]`) → uploaded gallery images with size and alignment
- Frontmatter `tags` → BookStack page tags
- Local images → BookStack Image Gallery URLs
- Image upload — local images are uploaded to BookStack Image Gallery, with de-duplication

## Development

```bash
npm run dev        # esbuild watch mode
npm run build      # Production build
npm run test       # Vitest
npm run lint       # ESLint
```

### Translations

UI strings live in `src/i18n/locales/`, one file per language. `en.ts` is the reference: the other files are typed against it, so a missing or unknown key fails the build, and `src/i18n/i18n.test.ts` checks that every translation uses the same `{placeholders}`. To add a language, copy `en.ts`, translate the values and register the locale in `src/i18n/index.ts`.

## License

Apache License 2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
