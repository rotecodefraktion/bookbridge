import { App, Notice, PluginSettingTab, Setting } from 'obsidian';
import type BookBridgePlugin from './main';
import { BookStackClient } from './api/client';
import { BookStackBook } from './api/types';
import { LOCALE_NAMES, LanguageSetting, SUPPORTED_LOCALES, detectLocale, t } from './i18n';

export type SyncMode = 'pull' | 'push' | 'bidirectional';
export type ConflictStrategy = 'ask' | 'local' | 'remote';

export interface BookBridgeSettings {
  baseUrl: string;
  tokenId: string;
  tokenSecret: string;
  syncFolder: string;
  downloadAssets: boolean;
  assetFolder: string;
  syncMode: SyncMode;
  conflictStrategy: ConflictStrategy;
  autoSync: boolean;
  autoSyncInterval: number;
  selectedBookIds: number[];
  debug: boolean;
  /** UI language: a supported locale, or `auto` to follow Obsidian / the OS */
  language: LanguageSetting;
  /** Ask for confirmation before connecting to a non-local `http://` URL */
  warnInsecureHttp: boolean;
}

export const DEFAULT_SETTINGS: BookBridgeSettings = {
  baseUrl: '',
  tokenId: '',
  tokenSecret: '',
  syncFolder: 'BookStack',
  downloadAssets: true,
  assetFolder: '_assets',
  syncMode: 'bidirectional',
  conflictStrategy: 'ask',
  autoSync: false,
  autoSyncInterval: 30,
  selectedBookIds: [],
  debug: false,
  language: 'auto',
  warnInsecureHttp: true,
};

export class BookBridgeSettingTab extends PluginSettingTab {
  plugin: BookBridgePlugin;
  private bookListContainer: HTMLElement | null = null;

  constructor(app: App, plugin: BookBridgePlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl('h2', { text: t('settings.title') });

    // --- Language ---
    new Setting(containerEl)
      .setName(t('settings.language.name'))
      .setDesc(t('settings.language.desc'))
      .addDropdown((dropdown) => {
        dropdown.addOption(
          'auto',
          t('settings.language.auto', { language: LOCALE_NAMES[detectLocale()] }),
        );
        for (const locale of SUPPORTED_LOCALES) {
          dropdown.addOption(locale, LOCALE_NAMES[locale]);
        }
        dropdown.setValue(this.plugin.settings.language).onChange(async (value) => {
          this.plugin.settings.language = value as LanguageSetting;
          await this.plugin.saveSettings();
          // Re-render so the settings tab switches language immediately
          this.display();
        });
      });

    // --- Connection ---
    containerEl.createEl('h3', { text: t('settings.connection.heading') });

    new Setting(containerEl)
      .setName(t('settings.url.name'))
      .setDesc(t('settings.url.desc'))
      .addText((text) =>
        text
          .setPlaceholder('https://books.example.com')
          .setValue(this.plugin.settings.baseUrl)
          .onChange(async (value) => {
            this.plugin.settings.baseUrl = value.trim().replace(/\/+$/, '');
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName(t('settings.warnHttp.name'))
      .setDesc(t('settings.warnHttp.desc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.warnInsecureHttp).onChange(async (value) => {
          this.plugin.settings.warnInsecureHttp = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName(t('settings.tokenId.name'))
      .setDesc(t('settings.tokenId.desc'))
      .addText((text) => {
        text.inputEl.type = 'password';
        text
          .setPlaceholder(t('settings.tokenId.placeholder'))
          .setValue(this.plugin.settings.tokenId)
          .onChange(async (value) => {
            this.plugin.settings.tokenId = value.trim();
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName(t('settings.tokenSecret.name'))
      .setDesc(t('settings.tokenSecret.desc'))
      .addText((text) => {
        text.inputEl.type = 'password';
        text
          .setPlaceholder(t('settings.tokenSecret.placeholder'))
          .setValue(this.plugin.settings.tokenSecret)
          .onChange(async (value) => {
            this.plugin.settings.tokenSecret = value.trim();
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName(t('settings.testConnection.name'))
      .setDesc(t('settings.testConnection.desc'))
      .addButton((button) =>
        button.setButtonText(t('settings.testConnection.button')).onClick(async () => {
          await this.testConnection();
        }),
      );

    // --- Sync Settings ---
    containerEl.createEl('h3', { text: t('settings.sync.heading') });

    new Setting(containerEl)
      .setName(t('settings.syncFolder.name'))
      .setDesc(t('settings.syncFolder.desc'))
      .addText((text) =>
        text
          .setPlaceholder('BookStack')
          .setValue(this.plugin.settings.syncFolder)
          .onChange(async (value) => {
            this.plugin.settings.syncFolder = value.trim() || 'BookStack';
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName(t('settings.syncMode.name'))
      .setDesc(t('settings.syncMode.desc'))
      .addDropdown((dropdown) =>
        dropdown
          .addOption('bidirectional', t('settings.syncMode.bidirectional'))
          .addOption('pull', t('settings.syncMode.pull'))
          .addOption('push', t('settings.syncMode.push'))
          .setValue(this.plugin.settings.syncMode)
          .onChange(async (value) => {
            this.plugin.settings.syncMode = value as SyncMode;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName(t('settings.conflict.name'))
      .setDesc(t('settings.conflict.desc'))
      .addDropdown((dropdown) =>
        dropdown
          .addOption('ask', t('settings.conflict.ask'))
          .addOption('local', t('settings.conflict.local'))
          .addOption('remote', t('settings.conflict.remote'))
          .setValue(this.plugin.settings.conflictStrategy)
          .onChange(async (value) => {
            this.plugin.settings.conflictStrategy = value as ConflictStrategy;
            await this.plugin.saveSettings();
          }),
      );

    // --- Assets ---
    containerEl.createEl('h3', { text: t('settings.assets.heading') });

    new Setting(containerEl)
      .setName(t('settings.downloadAssets.name'))
      .setDesc(t('settings.downloadAssets.desc'))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.downloadAssets)
          .onChange(async (value) => {
            this.plugin.settings.downloadAssets = value;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName(t('settings.assetFolder.name'))
      .setDesc(t('settings.assetFolder.desc'))
      .addText((text) =>
        text
          .setPlaceholder('_assets')
          .setValue(this.plugin.settings.assetFolder)
          .onChange(async (value) => {
            this.plugin.settings.assetFolder = value.trim() || '_assets';
            await this.plugin.saveSettings();
          }),
      );

    // --- Auto Sync ---
    containerEl.createEl('h3', { text: t('settings.autoSync.heading') });

    new Setting(containerEl)
      .setName(t('settings.autoSync.name'))
      .setDesc(t('settings.autoSync.desc'))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.autoSync)
          .onChange(async (value) => {
            this.plugin.settings.autoSync = value;
            await this.plugin.saveSettings();
            this.plugin.configureAutoSync();
          }),
      );

    new Setting(containerEl)
      .setName(t('settings.autoSyncInterval.name'))
      .setDesc(t('settings.autoSyncInterval.desc'))
      .addText((text) =>
        text
          .setPlaceholder('30')
          .setValue(String(this.plugin.settings.autoSyncInterval))
          .onChange(async (value) => {
            const num = parseInt(value, 10);
            if (!isNaN(num) && num > 0) {
              this.plugin.settings.autoSyncInterval = num;
              await this.plugin.saveSettings();
              this.plugin.configureAutoSync();
            }
          }),
      );

    // --- Developer ---
    containerEl.createEl('h3', { text: t('settings.developer.heading') });

    new Setting(containerEl)
      .setName(t('settings.debug.name'))
      .setDesc(t('settings.debug.desc'))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.debug)
          .onChange(async (value) => {
            this.plugin.settings.debug = value;
            await this.plugin.saveSettings();
          }),
      );

    // --- Book Selection ---
    containerEl.createEl('h3', { text: t('settings.books.heading') });

    new Setting(containerEl)
      .setName(t('settings.books.name'))
      .setDesc(t('settings.books.desc'))
      .addButton((button) =>
        button.setButtonText(t('settings.books.load')).onClick(async () => {
          await this.loadBookSelection();
        }),
      );

    this.bookListContainer = containerEl.createDiv('bookbridge-book-list');
    this.renderBookSelection([]);
  }

  private async testConnection(): Promise<void> {
    const { baseUrl, tokenId, tokenSecret } = this.plugin.settings;

    if (!baseUrl) {
      new Notice(`BookBridge: ${t('notice.enterUrl')}`);
      return;
    }

    if (!baseUrl.startsWith('https://')) {
      if (baseUrl.startsWith('http://')) {
        if (this.plugin.settings.warnInsecureHttp) {
          new Notice(`BookBridge: ${t('notice.httpInsecure')}`);
        }
      } else {
        new Notice(`BookBridge: ${t('notice.urlMustBeHttps')}`);
        return;
      }
    }

    if (!tokenId || !tokenSecret) {
      new Notice(`BookBridge: ${t('notice.enterToken')}`);
      return;
    }

    try {
      const client = new BookStackClient(baseUrl, tokenId, tokenSecret);
      await client.testConnection();
      new Notice(`BookBridge: ${t('notice.connectionSuccess')}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      new Notice(`BookBridge: ${t('notice.connectionFailed', { message })}`);
    }
  }

  private async loadBookSelection(): Promise<void> {
    const { baseUrl, tokenId, tokenSecret } = this.plugin.settings;

    if (!baseUrl || !tokenId || !tokenSecret) {
      new Notice(`BookBridge: ${t('notice.configureFirst')}`);
      return;
    }

    try {
      const client = new BookStackClient(baseUrl, tokenId, tokenSecret);
      const books = await client.getAllBooks();
      this.renderBookSelection(books);
      new Notice(`BookBridge: ${t('notice.booksLoaded', { count: books.length })}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      new Notice(`BookBridge: ${t('notice.booksLoadFailed', { message })}`);
    }
  }

  private renderBookSelection(books: BookStackBook[]): void {
    if (!this.bookListContainer) return;
    this.bookListContainer.empty();

    if (books.length === 0) {
      this.bookListContainer.createEl('p', {
        text: t('settings.books.empty'),
        cls: 'bookbridge-book-list-empty',
      });
      return;
    }

    const selected = new Set(this.plugin.settings.selectedBookIds);
    const allSelected = selected.size === 0;

    // Select All / Deselect All buttons
    const buttonRow = this.bookListContainer.createDiv('bookbridge-book-list-actions');

    const selectAllBtn = buttonRow.createEl('button', { text: t('settings.books.selectAll') });
    selectAllBtn.addEventListener('click', async () => {
      this.plugin.settings.selectedBookIds = [];
      await this.plugin.saveSettings();
      this.renderBookSelection(books);
    });

    const deselectAllBtn = buttonRow.createEl('button', { text: t('settings.books.deselectAll') });
    deselectAllBtn.addEventListener('click', async () => {
      this.plugin.settings.selectedBookIds = [-1]; // sentinel: explicit empty selection
      await this.plugin.saveSettings();
      this.renderBookSelection(books);
    });

    // Info text
    if (allSelected) {
      this.bookListContainer.createEl('p', {
        text: t('settings.books.allInfo'),
        cls: 'bookbridge-book-list-info',
      });
    }

    // Book checkboxes
    const list = this.bookListContainer.createDiv('bookbridge-book-checkboxes');

    for (const book of books) {
      const isChecked = allSelected || selected.has(book.id);

      const row = list.createDiv('bookbridge-book-row');
      const checkbox = row.createEl('input', { type: 'checkbox' });
      checkbox.checked = isChecked;
      checkbox.dataset.bookId = String(book.id);

      row.createEl('label', { text: book.name });

      checkbox.addEventListener('change', async () => {
        await this.toggleBook(book.id, checkbox.checked, books);
      });
    }
  }

  private async toggleBook(
    bookId: number,
    checked: boolean,
    allBooks: BookStackBook[],
  ): Promise<void> {
    let selected = new Set(this.plugin.settings.selectedBookIds);

    // If currently "all" (empty array) and user unchecks one,
    // switch to explicit list with all except the unchecked one
    if (selected.size === 0 && !checked) {
      selected = new Set(allBooks.map((b) => b.id));
      selected.delete(bookId);
    } else if (checked) {
      selected.add(bookId);
      selected.delete(-1); // remove sentinel if present
      // If all books are now selected, revert to empty (= all)
      if (selected.size === allBooks.length) {
        selected.clear();
      }
    } else {
      selected.delete(bookId);
      if (selected.size === 0) {
        selected.add(-1); // sentinel for "none selected"
      }
    }

    this.plugin.settings.selectedBookIds = Array.from(selected);
    await this.plugin.saveSettings();
  }
}
