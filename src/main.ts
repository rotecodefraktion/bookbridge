import { Notice, Plugin, SuggestModal, App } from 'obsidian';
import { BookBridgeSettings, BookBridgeSettingTab, DEFAULT_SETTINGS } from './settings';
import { BookStackClient, BookStackAuthError } from './api/client';
import { BookStackBook } from './api/types';
import { pullSync } from './sync/pull';
import { pushSync } from './sync/push';
import { bidirectionalSync } from './sync/bidirectional';
import { showHttpWarningModal } from './ui/http-warning-modal';
import { setDebugMode } from './utils/logger';
import { setLanguage, t } from './i18n';

class BookSuggestModal extends SuggestModal<BookStackBook> {
  private books: BookStackBook[];
  private onSelect: (book: BookStackBook) => void;

  constructor(
    app: App,
    books: BookStackBook[],
    onSelect: (book: BookStackBook) => void,
  ) {
    super(app);
    this.books = books;
    this.onSelect = onSelect;
  }

  getSuggestions(query: string): BookStackBook[] {
    const lower = query.toLowerCase();
    return this.books.filter((b) =>
      b.name.toLowerCase().includes(lower),
    );
  }

  renderSuggestion(book: BookStackBook, el: HTMLElement): void {
    el.createEl('div', { text: book.name });
    el.createEl('small', { text: book.description || t('bookPicker.noDescription') });
  }

  onChooseSuggestion(book: BookStackBook): void {
    this.onSelect(book);
  }
}

export default class BookBridgePlugin extends Plugin {
  settings: BookBridgeSettings = DEFAULT_SETTINGS;
  private statusBarEl: HTMLElement | null = null;
  private autoSyncInterval: number | null = null;
  private isSyncing = false;

  async onload(): Promise<void> {
    await this.loadSettings();
    setDebugMode(this.settings.debug);
    setLanguage(this.settings.language);

    this.addSettingTab(new BookBridgeSettingTab(this.app, this));

    this.statusBarEl = this.addStatusBarItem();
    this.setStatus(t('status.ready'));

    this.addRibbonIcon('book-open', t('ribbon.sync'), async () => {
      await this.sync();
    });

    this.addCommand({
      id: 'bookbridge-sync',
      name: t('command.sync'),
      callback: async () => {
        await this.sync();
      },
    });

    this.addCommand({
      id: 'bookbridge-pull',
      name: t('command.pull'),
      callback: async () => {
        await this.pull();
      },
    });

    this.addCommand({
      id: 'bookbridge-pull-book',
      name: t('command.pullBook'),
      callback: async () => {
        await this.pullSingleBook();
      },
    });

    this.addCommand({
      id: 'bookbridge-push',
      name: t('command.push'),
      callback: async () => {
        await this.push();
      },
    });

    this.addCommand({
      id: 'bookbridge-push-book',
      name: t('command.pushBook'),
      callback: async () => {
        await this.pushSingleBook();
      },
    });

    this.addCommand({
      id: 'bookbridge-sync-book',
      name: t('command.syncBook'),
      callback: async () => {
        await this.syncSingleBook();
      },
    });

    this.configureAutoSync();
  }

  onunload(): void {
    this.clearAutoSync();
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    setDebugMode(this.settings.debug);
    setLanguage(this.settings.language);
  }

  setStatus(text: string): void {
    if (this.statusBarEl) {
      this.statusBarEl.setText(`BookBridge: ${text}`);
    }
  }

  async createClient(): Promise<BookStackClient | null> {
    const { baseUrl, tokenId, tokenSecret } = this.settings;
    if (!baseUrl || !tokenId || !tokenSecret) {
      new Notice(`BookBridge: ${t('notice.configureConnection')}`);
      return null;
    }

    // Security: warn about HTTP connections (except localhost)
    if (baseUrl.startsWith('http://') && !this.isLocalUrl(baseUrl)) {
      const confirmed = await showHttpWarningModal(this.app);
      if (!confirmed) {
        new Notice(`BookBridge: ${t('notice.connectionCancelledHttp')}`);
        return null;
      }
    }

    return new BookStackClient(baseUrl, tokenId, tokenSecret);
  }

  private isLocalUrl(url: string): boolean {
    try {
      const hostname = new URL(url).hostname;
      return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname.endsWith('.local');
    } catch {
      return false;
    }
  }

  configureAutoSync(): void {
    this.clearAutoSync();

    if (this.settings.autoSync && this.settings.autoSyncInterval > 0) {
      const intervalMs = this.settings.autoSyncInterval * 60 * 1000;
      this.autoSyncInterval = window.setInterval(async () => {
        await this.sync();
      }, intervalMs);
      this.registerInterval(this.autoSyncInterval);
    }
  }

  private clearAutoSync(): void {
    if (this.autoSyncInterval !== null) {
      window.clearInterval(this.autoSyncInterval);
      this.autoSyncInterval = null;
    }
  }

  private async showBookSelector(
    onSelect: (book: BookStackBook) => void,
  ): Promise<void> {
    const client = await this.createClient();
    if (!client) return;

    try {
      const books = await client.getAllBooks();
      new BookSuggestModal(this.app, books, onSelect).open();
    } catch (error) {
      this.handleSyncError(error);
    }
  }

  async sync(): Promise<void> {
    if (this.isSyncing) {
      new Notice(`BookBridge: ${t('notice.syncInProgress')}`);
      return;
    }

    const client = await this.createClient();
    if (!client) return;

    this.isSyncing = true;
    this.setStatus(t('status.syncing'));

    try {
      await bidirectionalSync(
        this.app,
        client,
        this.settings,
        (s) => this.setStatus(s),
      );
    } catch (error) {
      this.handleSyncError(error);
    } finally {
      this.isSyncing = false;
      this.setStatus(t('status.ready'));
    }
  }

  async pull(): Promise<void> {
    if (this.isSyncing) {
      new Notice(`BookBridge: ${t('notice.syncInProgress')}`);
      return;
    }

    const client = await this.createClient();
    if (!client) return;

    this.isSyncing = true;
    this.setStatus(t('status.pulling'));

    try {
      await pullSync(
        this.app,
        client,
        this.settings,
        (s) => this.setStatus(s),
      );
    } catch (error) {
      this.handleSyncError(error);
    } finally {
      this.isSyncing = false;
      this.setStatus(t('status.ready'));
    }
  }

  private async pullSingleBook(): Promise<void> {
    await this.showBookSelector(async (book) => {
      if (this.isSyncing) {
        new Notice(`BookBridge: ${t('notice.syncInProgress')}`);
        return;
      }

      const client = await this.createClient();
      if (!client) return;

      this.isSyncing = true;
      this.setStatus(t('status.pullingBook', { book: book.name }));

      try {
        await pullSync(
          this.app,
          client,
          this.settings,
          (s) => this.setStatus(s),
          book.id,
        );
      } catch (error) {
        this.handleSyncError(error);
      } finally {
        this.isSyncing = false;
        this.setStatus(t('status.ready'));
      }
    });
  }

  async push(): Promise<void> {
    if (this.isSyncing) {
      new Notice(`BookBridge: ${t('notice.syncInProgress')}`);
      return;
    }

    const client = await this.createClient();
    if (!client) return;

    this.isSyncing = true;
    this.setStatus(t('status.pushing'));

    try {
      await pushSync(
        this.app,
        client,
        this.settings,
        (s) => this.setStatus(s),
      );
    } catch (error) {
      this.handleSyncError(error);
    } finally {
      this.isSyncing = false;
      this.setStatus(t('status.ready'));
    }
  }

  private async pushSingleBook(): Promise<void> {
    await this.showBookSelector(async (book) => {
      if (this.isSyncing) {
        new Notice(`BookBridge: ${t('notice.syncInProgress')}`);
        return;
      }

      const client = await this.createClient();
      if (!client) return;

      this.isSyncing = true;
      this.setStatus(t('status.pushingBook', { book: book.name }));

      try {
        await pushSync(
          this.app,
          client,
          this.settings,
          (s) => this.setStatus(s),
          book.id,
        );
      } catch (error) {
        this.handleSyncError(error);
      } finally {
        this.isSyncing = false;
        this.setStatus(t('status.ready'));
      }
    });
  }

  private async syncSingleBook(): Promise<void> {
    await this.showBookSelector(async (book) => {
      if (this.isSyncing) {
        new Notice(`BookBridge: ${t('notice.syncInProgress')}`);
        return;
      }

      const client = await this.createClient();
      if (!client) return;

      this.isSyncing = true;
      this.setStatus(t('status.syncingBook', { book: book.name }));

      try {
        await bidirectionalSync(
          this.app,
          client,
          this.settings,
          (s) => this.setStatus(s),
          book.id,
        );
      } catch (error) {
        this.handleSyncError(error);
      } finally {
        this.isSyncing = false;
        this.setStatus(t('status.ready'));
      }
    });
  }

  private handleSyncError(error: unknown): void {
    if (error instanceof BookStackAuthError) {
      new Notice(`BookBridge: ${t('notice.authFailed')}`);
      this.clearAutoSync();
    } else {
      const message = error instanceof Error ? error.message : String(error);
      new Notice(`BookBridge: ${t('notice.syncFailed', { message })}`);
    }
  }
}
