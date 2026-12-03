import { App, Modal, Setting } from 'obsidian';
import { t } from '../i18n';

export type ConflictResolution = 'local' | 'remote' | 'skip';

export interface ConflictInfo {
  pageName: string;
  vaultPath: string;
  bookstackId: number;
  localContent: string;
  remoteContent: string;
}

export function showConflictModal(
  app: App,
  conflict: ConflictInfo,
): Promise<ConflictResolution> {
  return new Promise((resolve) => {
    const modal = new ConflictModal(app, conflict, resolve);
    modal.open();
  });
}

export function showBatchConflictModal(
  app: App,
  conflicts: ConflictInfo[],
): Promise<Map<number, ConflictResolution>> {
  return new Promise((resolve) => {
    const modal = new BatchConflictModal(app, conflicts, resolve);
    modal.open();
  });
}

class ConflictModal extends Modal {
  private conflict: ConflictInfo;
  private resolve: (resolution: ConflictResolution) => void;
  private resolved = false;

  constructor(
    app: App,
    conflict: ConflictInfo,
    resolve: (resolution: ConflictResolution) => void,
  ) {
    super(app);
    this.conflict = conflict;
    this.resolve = resolve;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('bookbridge-conflict-modal');

    contentEl.createEl('h2', { text: t('conflict.title') });
    contentEl.createEl('p', {
      text: t('conflict.changedBoth', { name: this.conflict.pageName }),
    });

    // Diff display
    const diffContainer = contentEl.createDiv('bookbridge-conflict-diff');

    const localPanel = diffContainer.createDiv('bookbridge-conflict-panel');
    localPanel.createEl('h4', { text: t('conflict.local') });
    const localPre = localPanel.createEl('pre');
    localPre.createEl('code', {
      text: truncateForDisplay(this.conflict.localContent),
    });

    const remotePanel = diffContainer.createDiv('bookbridge-conflict-panel');
    remotePanel.createEl('h4', { text: t('conflict.remote') });
    const remotePre = remotePanel.createEl('pre');
    remotePre.createEl('code', {
      text: truncateForDisplay(this.conflict.remoteContent),
    });

    // Action buttons
    new Setting(contentEl)
      .addButton((btn) =>
        btn
          .setButtonText(t('conflict.keepLocal'))
          .setCta()
          .onClick(() => {
            this.resolved = true;
            this.resolve('local');
            this.close();
          }),
      )
      .addButton((btn) =>
        btn.setButtonText(t('conflict.keepRemote')).onClick(() => {
          this.resolved = true;
          this.resolve('remote');
          this.close();
        }),
      )
      .addButton((btn) =>
        btn.setButtonText(t('common.skip')).onClick(() => {
          this.resolved = true;
          this.resolve('skip');
          this.close();
        }),
      );
  }

  onClose(): void {
    if (!this.resolved) {
      this.resolve('skip');
    }
  }
}

class BatchConflictModal extends Modal {
  private conflicts: ConflictInfo[];
  private resolve: (resolutions: Map<number, ConflictResolution>) => void;
  private resolutions: Map<number, ConflictResolution>;
  private resolved = false;

  constructor(
    app: App,
    conflicts: ConflictInfo[],
    resolve: (resolutions: Map<number, ConflictResolution>) => void,
  ) {
    super(app);
    this.conflicts = conflicts;
    this.resolve = resolve;
    this.resolutions = new Map();
    // Default all to skip
    for (const c of conflicts) {
      this.resolutions.set(c.bookstackId, 'skip');
    }
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('bookbridge-batch-conflict-modal');

    contentEl.createEl('h2', { text: t('conflict.batchTitle', { count: this.conflicts.length }) });

    // Bulk actions
    const bulkRow = contentEl.createDiv('bookbridge-batch-actions');
    const keepAllLocal = bulkRow.createEl('button', { text: t('conflict.keepAllLocal') });
    keepAllLocal.addEventListener('click', () => {
      for (const c of this.conflicts) {
        this.resolutions.set(c.bookstackId, 'local');
      }
      this.resolved = true;
      this.resolve(this.resolutions);
      this.close();
    });

    const keepAllRemote = bulkRow.createEl('button', {
      text: t('conflict.keepAllRemote'),
    });
    keepAllRemote.addEventListener('click', () => {
      for (const c of this.conflicts) {
        this.resolutions.set(c.bookstackId, 'remote');
      }
      this.resolved = true;
      this.resolve(this.resolutions);
      this.close();
    });

    // Per-conflict choices
    const list = contentEl.createDiv('bookbridge-batch-list');
    for (const conflict of this.conflicts) {
      const row = list.createDiv('bookbridge-batch-row');
      row.createEl('span', { text: conflict.pageName, cls: 'bookbridge-batch-name' });

      const select = row.createEl('select');
      select.createEl('option', { text: t('conflict.keepLocal'), value: 'local' });
      select.createEl('option', { text: t('conflict.keepRemote'), value: 'remote' });
      const optSkip = select.createEl('option', { text: t('common.skip'), value: 'skip' });
      optSkip.selected = true;

      select.addEventListener('change', () => {
        this.resolutions.set(
          conflict.bookstackId,
          select.value as ConflictResolution,
        );
      });
    }

    new Setting(contentEl).addButton((btn) =>
      btn
        .setButtonText(t('common.apply'))
        .setCta()
        .onClick(() => {
          this.resolved = true;
          this.resolve(this.resolutions);
          this.close();
        }),
    );
  }

  onClose(): void {
    if (!this.resolved) {
      this.resolve(this.resolutions);
    }
  }
}

function truncateForDisplay(content: string, maxLines = 30): string {
  const lines = content.split('\n');
  if (lines.length <= maxLines) return content;
  return lines.slice(0, maxLines).join('\n') + `\n${t('conflict.moreLines', { count: lines.length - maxLines })}`;
}
