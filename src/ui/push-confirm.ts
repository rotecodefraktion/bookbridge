import { App, Modal, Setting } from 'obsidian';
import { t } from '../i18n';

export interface PushCandidate {
  vaultPath: string;
  bookstackId: number | null;
  pageName: string;
  isNew: boolean;
}

export function showPushConfirmModal(
  app: App,
  candidates: PushCandidate[],
): Promise<boolean> {
  return new Promise((resolve) => {
    const modal = new PushConfirmModal(app, candidates, resolve);
    modal.open();
  });
}

class PushConfirmModal extends Modal {
  private candidates: PushCandidate[];
  private resolve: (confirmed: boolean) => void;
  private resolved = false;

  constructor(
    app: App,
    candidates: PushCandidate[],
    resolve: (confirmed: boolean) => void,
  ) {
    super(app);
    this.candidates = candidates;
    this.resolve = resolve;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl('h2', { text: t('push.title') });

    const newCount = this.candidates.filter((c) => c.isNew).length;
    const updateCount = this.candidates.length - newCount;

    const summary = contentEl.createEl('p');
    if (updateCount > 0) {
      summary.appendText(`${t('push.willUpdate', { count: updateCount })} `);
    }
    if (newCount > 0) {
      summary.appendText(t('push.willCreate', { count: newCount }));
    }

    const list = contentEl.createEl('ul', { cls: 'bookbridge-push-list' });
    for (const candidate of this.candidates) {
      const li = list.createEl('li');
      const label = `${candidate.isNew ? t('push.badgeNew') : t('push.badgeUpdate')} `;
      li.createEl('span', { text: label, cls: 'bookbridge-push-badge' });
      li.appendText(candidate.pageName);
    }

    new Setting(contentEl)
      .addButton((btn) =>
        btn
          .setButtonText(t('push.button'))
          .setCta()
          .onClick(() => {
            this.resolved = true;
            this.resolve(true);
            this.close();
          }),
      )
      .addButton((btn) =>
        btn.setButtonText(t('common.cancel')).onClick(() => {
          this.resolved = true;
          this.resolve(false);
          this.close();
        }),
      );
  }

  onClose(): void {
    if (!this.resolved) {
      this.resolve(false);
    }
  }
}
