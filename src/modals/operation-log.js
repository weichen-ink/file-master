import { modalTitle } from '../ui/navigation.js';
import { loadOperationLogs, getLogFilePath, formatLogsForExport, clearOperationLogs } from '../plugin/logging.js';
import { Notice } from 'obsidian';
import { FileMasterModal as Modal } from '../ui/modal.js';

/**
 * Operation & Debug Log Viewer/Exporter Modal
 */
export class OperationLogModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.filterMode = 'all'; // 'all' | 'errors'
    this.searchQuery = '';
  }

  t(k, p) {
    return this.plugin ? this.plugin.t(k, p) : k;
  }

  async onOpen() {
    if (this.plugin) {
      await loadOperationLogs(this.plugin);
    }
    this.render();
  }

  render() {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass('fm-operation-log-dialog');
    const panel = contentEl.createDiv({ cls: 'fm-operation-log' });

    modalTitle(this, this.t('opLogTitle'));

    panel.createEl('p', {
      cls: 'fm-operation-log-path',
      text: this.t('opLogPathHint', { path: this.plugin ? getLogFilePath(this.plugin) : '.obsidian/plugins/file-master/operation.log' }),
    });

    const allLogs = Array.isArray(this.plugin?.operationLogs) ? [...this.plugin.operationLogs].reverse() : [];
    const errCount = allLogs.filter((entry) => entry.level === 'ERROR' || entry.level === 'WARN').length;
    const searchLabel = this.t('opLogSearchPlaceholder');
    const searchInput = panel.createEl('input', {
      type: 'search',
      placeholder: searchLabel,
      value: this.searchQuery,
      attr: { 'aria-label': searchLabel },
    });

    const filters = panel.createDiv({ cls: 'fm-operation-log-filters' });
    const allBtn = filters.createEl('button', {
      text: `${this.t('opLogFilterAll')} (${allLogs.length})`,
      attr: { type: 'button' },
    });
    const errBtn = filters.createEl('button', {
      text: `${this.t('opLogFilterErrors')} (${errCount})`,
      attr: { type: 'button' },
    });
    const listEl = panel.createDiv({ cls: 'fm-scroll-list', attr: { 'aria-live': 'polite' } });
    const refresh = () => {
      allBtn.setAttribute('aria-pressed', String(this.filterMode === 'all'));
      errBtn.setAttribute('aria-pressed', String(this.filterMode === 'errors'));
      this.renderLogList(listEl, allLogs);
    };
    allBtn.onclick = () => {
      this.filterMode = 'all';
      refresh();
    };
    errBtn.onclick = () => {
      this.filterMode = 'errors';
      refresh();
    };
    searchInput.oninput = () => {
      this.searchQuery = searchInput.value;
      refresh();
    };
    refresh();

    const actions = panel.createDiv({ cls: 'fm-operation-log-actions' });
    const copyBtn = actions.createEl('button', {
      text: this.t('opLogCopyAll'),
      attr: { type: 'button' },
    });
    copyBtn.disabled = allLogs.length === 0;
    copyBtn.onclick = async () => {
      const text = (this.plugin == null ? undefined : formatLogsForExport(this.plugin)) || '';
      await navigator.clipboard.writeText(text);
      new Notice(this.t('opLogCopiedNotice'));
    };

    const exportBtn = actions.createEl('button', {
      text: this.t('opLogExportFile'),
      attr: { type: 'button' },
    });
    exportBtn.disabled = allLogs.length === 0;
    exportBtn.onclick = () => {
      const text = (this.plugin == null ? undefined : formatLogsForExport(this.plugin)) || '';
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const now = new Date();
      const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
      a.href = url;
      a.download = `file-master-debug-${dateStr}.log`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    };

    const clearBtn = actions.createEl('button', {
      cls: 'fm-operation-log-clear',
      text: this.t('opLogClear'),
      attr: { type: 'button' },
    });
    clearBtn.hidden = allLogs.length === 0;
    clearBtn.onclick = async () => {
      if (this.plugin) {
        await clearOperationLogs(this.plugin);
      }
      new Notice(this.t('opLogClearedNotice'));
      this.render();
    };
  }

  renderLogList(listEl, allLogs) {
    listEl.empty();
    let filtered = allLogs;
    if (this.filterMode === 'errors') {
      filtered = filtered.filter((e) => e.level === 'ERROR' || e.level === 'WARN');
    }
    if (this.searchQuery) {
      const query = this.searchQuery.toLowerCase();
      filtered = filtered.filter((e) => {
        const hay = `${e.ts || ''} ${e.level || ''} ${e.action || ''} ${e.summary || ''} ${e.details ? JSON.stringify(e.details) : ''}`.toLowerCase();
        return hay.includes(query);
      });
    }

    if (filtered.length === 0) {
      listEl.createDiv({
        cls: 'fm-operation-log-empty',
        text: this.t('opLogEmpty'),
      });
      return;
    }

    for (const entry of filtered) {
      const row = listEl.createDiv({ cls: 'fm-list-item' });
      const col = row.createDiv({
        attr: { style: 'display:flex; flex-direction:column; gap:4px; flex:1; overflow:hidden;' }
      });

      const topRow = col.createDiv({
        attr: { style: 'display:flex; align-items:center; gap:6px; flex-wrap:wrap;' }
      });
      let levelCls = 'fm-tag-info';
      if (entry.level === 'ERROR') levelCls = 'fm-tag-error';
      else if (entry.level === 'WARN') levelCls = 'fm-tag-warning';

      topRow.createSpan({ text: entry.level || 'INFO', cls: `fm-tag ${levelCls}` });
      if (entry.action) {
        topRow.createEl('code', { text: entry.action, attr: { style: 'font-size: 11px;' } });
      }
      topRow.createSpan({
        text: entry.ts || '',
        attr: { style: 'font-size: 11px; color: var(--text-muted); margin-left: auto;' }
      });

      col.createDiv({
        text: entry.summary || '',
        attr: { style: 'font-size: 12px; font-weight: 500; word-break: break-word;' }
      });

      if (entry.details && Object.keys(entry.details).length > 0) {
        col.createDiv({
          text: JSON.stringify(entry.details),
          cls: 'fm-health-context-quote',
          attr: { style: 'font-family: var(--font-monospace); font-size: 11px; word-break: break-all;' }
        });
      }
    }
  }

  onClose() {
    this.contentEl.empty();
  }
}
