(function () {
  'use strict';

  const ns = window.DiffMergeStudio;
  const MAX_FILE_BYTES = 2 * 1024 * 1024;

  const SAMPLE_OLD = [
    'server {',
    '  listen 80;',
    '  server_name app.local;',
    '  gzip on;',
    '  gzip_types text/plain text/css application/json;',
    '',
    '  location /api/ {',
    '    proxy_pass http://backend:3000;',
    '    proxy_read_timeout 30s;',
    '  }',
    '',
    '  location /health {',
    '    return 200 "ok";',
    '  }',
    '}',
  ].join('\n');

  const SAMPLE_NEW = [
    'server {',
    '  listen 443 ssl http2;',
    '  server_name app.local;',
    '  gzip on;',
    '  gzip_types text/plain text/css application/json application/javascript;',
    '  add_header X-Content-Type-Options "nosniff" always;',
    '',
    '  location /api/ {',
    '    proxy_pass http://backend:8080;',
    '    proxy_read_timeout 60s;',
    '    proxy_next_upstream error timeout;',
    '  }',
    '',
    '  location /health {',
    '    return 200 "ok";',
    '  }',
    '}',
  ].join('\n');

  const SAMPLE_BASE = [
    'host = "127.0.0.1"',
    'port = 5432',
    'pool_min = 2',
    'pool_max = 10',
    'timeout_ms = 5000',
    'ssl_mode = "prefer"',
    'log_level = "info"',
  ].join('\n');

  const SAMPLE_LOCAL = [
    'host = "127.0.0.1"',
    'port = 5432',
    'pool_min = 4',
    'pool_max = 20',
    'timeout_ms = 3000',
    'ssl_mode = "prefer"',
    'log_level = "info"',
  ].join('\n');

  const SAMPLE_REMOTE = [
    'host = "127.0.0.1"',
    'port = 5432',
    'pool_min = 2',
    'pool_max = 10',
    'timeout_ms = 8000',
    'ssl_mode = "require"',
    'log_level = "warn"',
  ].join('\n');

  const state = {
    tab: 'diff',
    layout: 'split',
    oldFileName: 'a/original.conf',
    newFileName: 'b/modificado.conf',
    lastDiff: null,
    rowEls: [],
    mergeResult: null,
  };

  const els = {
    tabDiff: document.getElementById('tab-diff'),
    tabMerge: document.getElementById('tab-merge'),
    diffSection: document.getElementById('diff-section'),
    mergeSection: document.getElementById('merge-section'),
    layoutSplit: document.getElementById('layout-split'),
    layoutUnified: document.getElementById('layout-unified'),
    ignoreWs: document.getElementById('opt-ignore-ws'),
    ignoreCase: document.getElementById('opt-ignore-case'),
    contextLines: document.getElementById('opt-context'),
    leftText: document.getElementById('left-text'),
    rightText: document.getElementById('right-text'),
    leftFile: document.getElementById('left-file'),
    rightFile: document.getElementById('right-file'),
    leftDrop: document.getElementById('left-drop'),
    rightDrop: document.getElementById('right-drop'),
    leftName: document.getElementById('left-name'),
    rightName: document.getElementById('right-name'),
    swapBtn: document.getElementById('btn-swap'),
    exportPatchBtn: document.getElementById('btn-export-patch'),
    copyPatchBtn: document.getElementById('btn-copy-patch'),
    statusMsg: document.getElementById('status-msg'),
    diffStats: document.getElementById('diff-stats'),
    diffContainer: document.getElementById('diff-container'),
    minimap: document.getElementById('minimap'),
    patchPreview: document.getElementById('patch-preview'),
    baseText: document.getElementById('base-text'),
    localText: document.getElementById('local-text'),
    remoteText: document.getElementById('remote-text'),
    runMergeBtn: document.getElementById('btn-run-merge'),
    mergeStats: document.getElementById('merge-stats'),
    mergeContainer: document.getElementById('merge-container'),
    mergedOutput: document.getElementById('merged-output'),
    copyMergedBtn: document.getElementById('btn-copy-merged'),
    downloadMergedBtn: document.getElementById('btn-download-merged'),
  };

  function setStatus(msg, tone) {
    els.statusMsg.textContent = msg || '';
    els.statusMsg.className = 'status-msg' + (tone ? ' tone-' + tone : '');
  }

  function updateDiff() {
    const opts = {
      ignoreWhitespace: els.ignoreWs.checked,
      ignoreCase: els.ignoreCase.checked,
    };
    const result = ns.diffLines(els.leftText.value, els.rightText.value, opts);
    state.lastDiff = result;

    els.diffStats.textContent =
      '+' +
      result.stats.added +
      ' / -' +
      result.stats.removed +
      '  |  ' +
      result.stats.changed +
      ' alterada(s)  |  ' +
      result.stats.hunkCount +
      ' hunk(s)';

    if (state.layout === 'split') {
      state.rowEls = ns.renderSplitView(els.diffContainer, result);
    } else {
      state.rowEls = ns.renderUnifiedView(els.diffContainer, result);
    }

    ns.renderMinimap(els.minimap, result, (entryIndex) => {
      const target = state.rowEls[entryIndex];
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });

    const context = Number(els.contextLines.value);
    const patch = ns.generateUnifiedPatch(result, {
      oldName: state.oldFileName,
      newName: state.newFileName,
      context: Number.isFinite(context) ? context : 3,
    });
    els.patchPreview.value = patch;
  }

  function downloadText(filename, content) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function copyText(text, label) {
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      setStatus('Clipboard indisponivel neste contexto; selecione e copie manualmente.', 'warning');
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => setStatus(label + ' copiado para a area de transferencia.', 'ok'),
      () => setStatus('Nao foi possivel copiar automaticamente.', 'warning')
    );
  }

  function readLocalFile(file, side) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setStatus('Arquivo excede o limite de 2 MB (' + file.name + ').', 'critical');
      return;
    }
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      const content = String(reader.result || '');
      if (side === 'left') {
        els.leftText.value = content;
        state.oldFileName = 'a/' + file.name;
        els.leftName.textContent = file.name;
      } else {
        els.rightText.value = content;
        state.newFileName = 'b/' + file.name;
        els.rightName.textContent = file.name;
      }
      setStatus('Arquivo carregado localmente: ' + file.name, 'ok');
      updateDiff();
    });
    reader.addEventListener('error', () => {
      setStatus('Erro ao ler arquivo local.', 'critical');
    });
    reader.readAsText(file);
  }

  function wireDropZone(zone, side) {
    zone.addEventListener('dragover', (ev) => {
      ev.preventDefault();
      zone.classList.add('is-dragover');
    });
    zone.addEventListener('dragleave', () => {
      zone.classList.remove('is-dragover');
    });
    zone.addEventListener('drop', (ev) => {
      ev.preventDefault();
      zone.classList.remove('is-dragover');
      const file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      readLocalFile(file, side);
    });
  }

  function updateMerge() {
    const result = ns.merge3Way(els.baseText.value, els.localText.value, els.remoteText.value);
    state.mergeResult = result;
    renderMergeState();
  }

  function renderMergeState() {
    if (!state.mergeResult) return;
    const pending = state.mergeResult.segments.filter(
      (s) => s.type === 'conflict' && !s.choice
    ).length;
    els.mergeStats.textContent =
      state.mergeResult.stats.autoMerged +
      ' auto-merge  |  ' +
      state.mergeResult.stats.conflicts +
      ' conflito(s)  |  ' +
      pending +
      ' pendente(s)';

    ns.renderMerge3View(els.mergeContainer, state.mergeResult, (conflictId, choice) => {
      for (let i = 0; i < state.mergeResult.segments.length; i += 1) {
        const seg = state.mergeResult.segments[i];
        if (seg.id === conflictId) {
          seg.choice = choice;
          break;
        }
      }
      renderMergeState();
    });

    els.mergedOutput.value = ns.buildMergedText(state.mergeResult);
  }

  function switchTab(tab) {
    state.tab = tab;
    const isDiff = tab === 'diff';
    els.diffSection.hidden = !isDiff;
    els.mergeSection.hidden = isDiff;
    els.tabDiff.classList.toggle('is-active', isDiff);
    els.tabMerge.classList.toggle('is-active', !isDiff);
    if (!isDiff && !state.mergeResult) {
      updateMerge();
    }
  }

  function switchLayout(layout) {
    state.layout = layout;
    els.layoutSplit.classList.toggle('is-active', layout === 'split');
    els.layoutUnified.classList.toggle('is-active', layout === 'unified');
    updateDiff();
  }

  els.tabDiff.addEventListener('click', () => switchTab('diff'));
  els.tabMerge.addEventListener('click', () => switchTab('merge'));
  els.layoutSplit.addEventListener('click', () => switchLayout('split'));
  els.layoutUnified.addEventListener('click', () => switchLayout('unified'));

  let inputTimer = null;
  function scheduleDiff() {
    if (inputTimer) clearTimeout(inputTimer);
    inputTimer = setTimeout(updateDiff, 120);
  }

  els.leftText.addEventListener('input', scheduleDiff);
  els.rightText.addEventListener('input', scheduleDiff);
  els.ignoreWs.addEventListener('change', updateDiff);
  els.ignoreCase.addEventListener('change', updateDiff);
  els.contextLines.addEventListener('change', updateDiff);

  els.leftFile.addEventListener('change', () => {
    readLocalFile(els.leftFile.files && els.leftFile.files[0], 'left');
    els.leftFile.value = '';
  });
  els.rightFile.addEventListener('change', () => {
    readLocalFile(els.rightFile.files && els.rightFile.files[0], 'right');
    els.rightFile.value = '';
  });

  wireDropZone(els.leftDrop, 'left');
  wireDropZone(els.rightDrop, 'right');

  els.swapBtn.addEventListener('click', () => {
    const tmpText = els.leftText.value;
    els.leftText.value = els.rightText.value;
    els.rightText.value = tmpText;
    const tmpName = state.oldFileName;
    state.oldFileName = state.newFileName;
    state.newFileName = tmpName;
    const tmpLabel = els.leftName.textContent;
    els.leftName.textContent = els.rightName.textContent;
    els.rightName.textContent = tmpLabel;
    updateDiff();
  });

  els.exportPatchBtn.addEventListener('click', () => {
    if (!state.lastDiff) updateDiff();
    downloadText('changes.patch', els.patchPreview.value);
    setStatus('Patch .patch gerado localmente.', 'ok');
  });

  els.copyPatchBtn.addEventListener('click', () => {
    copyText(els.patchPreview.value, 'Unified diff');
  });

  els.runMergeBtn.addEventListener('click', updateMerge);
  els.copyMergedBtn.addEventListener('click', () => {
    copyText(els.mergedOutput.value, 'Resultado do merge');
  });
  els.downloadMergedBtn.addEventListener('click', () => {
    downloadText('merged.txt', els.mergedOutput.value);
    setStatus('Arquivo merged.txt baixado.', 'ok');
  });

  els.leftText.value = SAMPLE_OLD;
  els.rightText.value = SAMPLE_NEW;
  els.baseText.value = SAMPLE_BASE;
  els.localText.value = SAMPLE_LOCAL;
  els.remoteText.value = SAMPLE_REMOTE;
  updateDiff();
})();
