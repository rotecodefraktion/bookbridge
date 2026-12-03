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
  /** Insecure-connection dialog currently open, shared so only one is ever shown. */
  private httpWarningPending: Promise<boolean> | null = null;
  /** HTTP base URL the user accepted ("Connect anyway") during this session. */
  private httpAcceptedUrl: string | null = null;
  /** HTTP base URL the user rejected during this session (auto sync stops asking). */
  private httpDeclinedUrl: string | null = null;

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

  /**
   * @param auto true when called by auto sync: after the user declined the
   *   insecure-connection dialog, auto sync skips silently instead of asking
   *   again on every interval.
   */
  async createClient(auto = false): Promise<BookStackClient | null> {
    const { baseUrl, tokenId, tokenSecret } = this.settings;
    if (!baseUrl || !tokenId || !tokenSecret) {
      new Notice(`BookBridge: ${t('notice.configureConnection')}`);
      return null;
    }

    // Security: warn about HTTP connections (except localhost)
    if (baseUrl.startsWith('http://') && !this.isLocalUrl(baseUrl)) {
      const confirmed = await this.confirmInsecureUrl(baseUrl, auto);
      if (!confirmed) return null;
    }

    return new BookStackClient(baseUrl, tokenId, tokenSecret);
  }

  /**
   * Ask once before using an HTTP URL. The answer is remembered for the
   * session, and callers arriving while the dialog is open (e.g. auto sync
   * ticks while Obsidian is idle) wait for that dialog instead of opening
   * another one. Disabled by the `warnInsecureHttp` setting.
   */
  private async confirmInsecureUrl(baseUrl: string, auto: boolean): Promise<boolean> {
    if (!this.settings.warnInsecureHttp) return true;
    if (this.httpAcceptedUrl === baseUrl) return true;
    if (auto && this.httpDeclinedUrl === baseUrl) return false;

    // Join a dialog that is already open: no second dialog, no second notice
    if (this.httpWarningPending) return this.httpWarningPending;

    this.httpWarningPending = showHttpWarningModal(this.app);
    try {
      const confirmed = await this.httpWarningPending;
      if (confirmed) {
        this.httpAcceptedUrl = baseUrl;
        this.httpDeclinedUrl = null;
      } else {
        this.httpDeclinedUrl = baseUrl;
        new Notice(`BookBridge: ${t('notice.connectionCancelledHttp')}`);
      }
      return confirmed;
    } finally {
      this.httpWarningPending = null;
    }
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
        await this.sync(true);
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

  /** @param auto true when started by the auto sync timer */
  async sync(auto = false): Promise<void> {
    if (this.isSyncing) {
      // Auto sync ticks while a sync is running are skipped silently
      if (!auto) new Notice(`BookBridge: ${t('notice.syncInProgress')}`);
      return;
    }

    const client = await this.createClient(auto);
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
