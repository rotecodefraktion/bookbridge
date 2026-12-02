import { App, Modal, Setting } from 'obsidian';
import { t } from '../i18n';

export function showHttpWarningModal(app: App): Promise<boolean> {
  return new Promise((resolve) => {
    const modal = new HttpWarningModal(app, resolve);
    modal.open();
  });
}

class HttpWarningModal extends Modal {
  private resolve: (confirmed: boolean) => void;
  private resolved = false;

  constructor(app: App, resolve: (confirmed: boolean) => void) {
    super(app);
    this.resolve = resolve;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();

    contentEl.createEl('h2', { text: t('http.title') });
    contentEl.createEl('p', {
      text: t('http.body'),
    });
    contentEl.createEl('p', {
      text: t('http.hint'),
    });

    new Setting(contentEl)
      .addButton((btn) =>
        btn
          .setButtonText(t('http.connectAnyway'))
          .setWarning()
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
