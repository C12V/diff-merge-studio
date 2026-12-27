(function (global) {
  'use strict';

  const ns = (global.DiffMergeStudio = global.DiffMergeStudio || {});

  function toUnifiedOps(diffResult) {
    const flat = [];
    for (let i = 0; i < diffResult.entries.length; i += 1) {
      const e = diffResult.entries[i];
      if (e.type === 'equal') {
        flat.push({ kind: ' ', oldNo: e.oldNo, newNo: e.newNo, text: e.oldText });
      } else if (e.type === 'delete') {
        flat.push({ kind: '-', oldNo: e.oldNo, newNo: null, text: e.oldText });
      } else if (e.type === 'insert') {
        flat.push({ kind: '+', oldNo: null, newNo: e.newNo, text: e.newText });
      } else if (e.type === 'change') {
        flat.push({ kind: '-', oldNo: e.oldNo, newNo: null, text: e.oldText });
        flat.push({ kind: '+', oldNo: null, newNo: e.newNo, text: e.newText });
      }
    }
    return flat;
  }

  function generateUnifiedPatch(diffResult, options) {
    const opts = options || {};
    const oldName = opts.oldName || 'a/original.txt';
    const newName = opts.newName || 'b/modificado.txt';
    const context = typeof opts.context === 'number' ? Math.max(0, opts.context) : 3;

    const ops = toUnifiedOps(diffResult);
    const changeIndices = [];
    for (let i = 0; i < ops.length; i += 1) {
      if (ops[i].kind !== ' ') changeIndices.push(i);
    }

    if (changeIndices.length === 0) {
      return '--- ' + oldName + '\n+++ ' + newName + '\n';
    }

    const ranges = [];
    for (let i = 0; i < changeIndices.length; i += 1) {
      const start = Math.max(0, changeIndices[i] - context);
      const end = Math.min(ops.length - 1, changeIndices[i] + context);
      const prev = ranges[ranges.length - 1];
      if (prev && start <= prev.end + 1) {
        prev.end = end;
      } else {
        ranges.push({ start, end });
      }
    }

    const lines = ['--- ' + oldName, '+++ ' + newName];

    for (let r = 0; r < ranges.length; r += 1) {
      const range = ranges[r];
      const slice = ops.slice(range.start, range.end + 1);
      let oldCount = 0;
      let newCount = 0;
      let oldStart = null;
      let newStart = null;

      for (let i = 0; i < slice.length; i += 1) {
        const op = slice[i];
        if (op.kind === ' ' || op.kind === '-') {
          if (oldStart === null) oldStart = op.oldNo;
          oldCount += 1;
        }
        if (op.kind === ' ' || op.kind === '+') {
          if (newStart === null) newStart = op.newNo;
          newCount += 1;
        }
      }

      const hdrOldStart = oldStart === null ? 0 : oldStart;
      const hdrNewStart = newStart === null ? 0 : newStart;
      lines.push(
        '@@ -' + hdrOldStart + ',' + oldCount + ' +' + hdrNewStart + ',' + newCount + ' @@'
      );

      for (let i = 0; i < slice.length; i += 1) {
        lines.push(slice[i].kind + slice[i].text);
      }
    }

    return lines.join('\n') + '\n';
  }

  ns.generateUnifiedPatch = generateUnifiedPatch;
})(window);
