(function (global) {
  'use strict';

  const ns = (global.DiffMergeStudio = global.DiffMergeStudio || {});

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function appendWordParts(container, parts, fallbackText) {
    if (!parts || parts.length === 0) {
      container.textContent = fallbackText === null || fallbackText === undefined ? '' : fallbackText;
      return;
    }
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      if (part.type === 'equal') {
        container.appendChild(document.createTextNode(part.text));
      } else {
        const cls = part.type === 'insert' ? 'tok-ins' : 'tok-del';
        container.appendChild(el('span', cls, part.text));
      }
    }
  }

  function renderSplitView(container, diffResult) {
    const table = el('div', 'diff-split');
    const frag = document.createDocumentFragment();
    const rowEls = [];

    for (let i = 0; i < diffResult.entries.length; i += 1) {
      const e = diffResult.entries[i];
      const row = el('div', 'split-row type-' + e.type);
      row.dataset.entryIndex = String(i);

      const leftNo = el('span', 'line-no', e.oldNo !== null ? String(e.oldNo) : '');
      const leftCode = el(
        'span',
        'line-code' + (e.type === 'delete' || e.type === 'change' ? ' is-del' : '')
      );
      if (e.oldText !== null) {
        appendWordParts(leftCode, e.oldParts, e.oldText);
      }

      const rightNo = el('span', 'line-no', e.newNo !== null ? String(e.newNo) : '');
      const rightCode = el(
        'span',
        'line-code' + (e.type === 'insert' || e.type === 'change' ? ' is-ins' : '')
      );
      if (e.newText !== null) {
        appendWordParts(rightCode, e.newParts, e.newText);
      }

      row.appendChild(leftNo);
      row.appendChild(leftCode);
      row.appendChild(rightNo);
      row.appendChild(rightCode);
      frag.appendChild(row);
      rowEls.push(row);
    }

    if (diffResult.entries.length === 0) {
      table.appendChild(el('p', 'empty-state', 'Nenhum texto para comparar.'));
    } else {
      table.appendChild(frag);
    }
    container.replaceChildren(table);
    return rowEls;
  }

  function renderUnifiedView(container, diffResult) {
    const list = el('div', 'diff-unified');
    const frag = document.createDocumentFragment();
    const rowEls = [];

    function makeLine(cls, sign, oldNo, newNo, parts, text, idx) {
      const row = el('div', 'uni-row ' + cls);
      if (idx !== null) row.dataset.entryIndex = String(idx);
      row.appendChild(el('span', 'line-no', oldNo !== null ? String(oldNo) : ''));
      row.appendChild(el('span', 'line-no', newNo !== null ? String(newNo) : ''));
      row.appendChild(el('span', 'line-sign', sign));
      const code = el('span', 'line-code');
      appendWordParts(code, parts, text);
      row.appendChild(code);
      return row;
    }

    for (let i = 0; i < diffResult.entries.length; i += 1) {
      const e = diffResult.entries[i];
      if (e.type === 'equal') {
        const row = makeLine('is-eq', ' ', e.oldNo, e.newNo, null, e.oldText, i);
        frag.appendChild(row);
        rowEls[i] = row;
      } else if (e.type === 'delete') {
        const row = makeLine('is-del', '-', e.oldNo, null, null, e.oldText, i);
        frag.appendChild(row);
        rowEls[i] = row;
      } else if (e.type === 'insert') {
        const row = makeLine('is-ins', '+', null, e.newNo, null, e.newText, i);
        frag.appendChild(row);
        rowEls[i] = row;
      } else if (e.type === 'change') {
        const delRow = makeLine('is-del', '-', e.oldNo, null, e.oldParts, e.oldText, i);
        const insRow = makeLine('is-ins', '+', null, e.newNo, e.newParts, e.newText, null);
        frag.appendChild(delRow);
        frag.appendChild(insRow);
        rowEls[i] = delRow;
      }
    }

    if (diffResult.entries.length === 0) {
      list.appendChild(el('p', 'empty-state', 'Nenhum texto para comparar.'));
    } else {
      list.appendChild(frag);
    }
    container.replaceChildren(list);
    return rowEls;
  }

  function renderMinimap(container, diffResult, onJump) {
    const total = diffResult.entries.length;
    if (total === 0) {
      container.replaceChildren();
      return;
    }

    const frag = document.createDocumentFragment();
    for (let i = 0; i < diffResult.hunks.length; i += 1) {
      const hunk = diffResult.hunks[i];
      const topPct = (hunk.startIndex / total) * 100;
      const heightPct = Math.max(2.2, ((hunk.endIndex - hunk.startIndex + 1) / total) * 100);
      const band = el('button', 'minimap-band type-' + hunk.type);
      band.type = 'button';
      band.style.top = topPct.toFixed(2) + '%';
      band.style.height = Math.min(heightPct, 100 - topPct).toFixed(2) + '%';
      band.title = 'Ir para hunk ' + (i + 1);
      band.addEventListener('click', () => onJump(hunk.startIndex));
      frag.appendChild(band);
    }
    container.replaceChildren(frag);
  }

  function renderMerge3View(container, mergeResult, onChoose) {
    const frag = document.createDocumentFragment();

    for (let i = 0; i < mergeResult.segments.length; i += 1) {
      const seg = mergeResult.segments[i];
      if (seg.type === 'equal') {
        const block = el('div', 'merge-block is-equal');
        for (let j = 0; j < seg.lines.length; j += 1) {
          block.appendChild(el('div', 'merge-line', seg.lines[j]));
        }
        frag.appendChild(block);
      } else if (seg.type === 'auto') {
        const block = el('div', 'merge-block is-auto');
        block.appendChild(
          el(
            'div',
            'merge-tag',
            'Aplicado automaticamente (' +
              (seg.source === 'both' ? 'local + remoto identicos' : seg.source) +
              ')'
          )
        );
        for (let j = 0; j < seg.lines.length; j += 1) {
          block.appendChild(el('div', 'merge-line', seg.lines[j]));
        }
        frag.appendChild(block);
      } else if (seg.type === 'conflict') {
        const card = el(
          'div',
          'conflict-card' + (seg.choice ? ' is-resolved' : ' is-unresolved')
        );
        const head = el('div', 'conflict-head');
        head.appendChild(
          el(
            'span',
            'conflict-label',
            seg.choice
              ? 'Conflito resolvido: ' + seg.choice.toUpperCase()
              : 'Conflito pendente (' + seg.id + ')'
          )
        );

        const actions = el('div', 'conflict-actions');
        const options = [
          ['local', 'Usar Local'],
          ['remote', 'Usar Remoto'],
          ['both', 'Manter Ambos'],
        ];
        for (let k = 0; k < options.length; k += 1) {
          const [choiceKey, label] = options[k];
          const btn = el(
            'button',
            'btn btn-sm' + (seg.choice === choiceKey ? ' btn-primary' : ''),
            label
          );
          btn.type = 'button';
          btn.addEventListener('click', () => onChoose(seg.id, choiceKey));
          actions.appendChild(btn);
        }
        head.appendChild(actions);
        card.appendChild(head);

        const cols = el('div', 'conflict-cols');

        const localBox = el('div', 'conflict-side side-local');
        localBox.appendChild(el('div', 'side-title', 'Local'));
        localBox.appendChild(
          el('pre', 'side-code', seg.localLines.length ? seg.localLines.join('\n') : '(vazio)')
        );

        const remoteBox = el('div', 'conflict-side side-remote');
        remoteBox.appendChild(el('div', 'side-title', 'Remoto'));
        remoteBox.appendChild(
          el('pre', 'side-code', seg.remoteLines.length ? seg.remoteLines.join('\n') : '(vazio)')
        );

        cols.appendChild(localBox);
        cols.appendChild(remoteBox);
        card.appendChild(cols);
        frag.appendChild(card);
      }
    }

    if (mergeResult.segments.length === 0) {
      frag.appendChild(el('p', 'empty-state', 'Preencha Base, Local e Remoto para iniciar o merge.'));
    }

    container.replaceChildren(frag);
  }

  ns.renderSplitView = renderSplitView;
  ns.renderUnifiedView = renderUnifiedView;
  ns.renderMinimap = renderMinimap;
  ns.renderMerge3View = renderMerge3View;
})(window);
