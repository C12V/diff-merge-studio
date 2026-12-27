(function (global) {
  'use strict';

  const ns = (global.DiffMergeStudio = global.DiffMergeStudio || {});

  function splitLines(text) {
    if (!text) return [];
    const normalized = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = normalized.split('\n');
    if (lines.length > 0 && lines[lines.length - 1] === '' && normalized.endsWith('\n')) {
      lines.pop();
    }
    return lines;
  }

  function normalizeLine(line, opts) {
    let out = line;
    if (opts && opts.ignoreWhitespace) {
      out = out.trim().replace(/\s+/g, ' ');
    }
    if (opts && opts.ignoreCase) {
      out = out.toLowerCase();
    }
    return out;
  }

  function myersEditScript(aKeys, bKeys) {
    const n = aKeys.length;
    const m = bKeys.length;
    const max = n + m;
    if (max === 0) return [];

    // Offset maps diagonal k in [-max, max] into non-negative array indices.
    const offset = max;
    const v = new Int32Array(2 * max + 1);
    const trace = [];

    for (let d = 0; d <= max; d += 1) {
      trace.push(new Int32Array(v));
      for (let k = -d; k <= d; k += 2) {
        let x;
        if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) {
          x = v[offset + k + 1];
        } else {
          x = v[offset + k - 1] + 1;
        }
        let y = x - k;
        while (x < n && y < m && aKeys[x] === bKeys[y]) {
          x += 1;
          y += 1;
        }
        v[offset + k] = x;
        if (x >= n && y >= m) {
          return backtrack(trace, aKeys, bKeys, offset);
        }
      }
    }
    return [];
  }

  function backtrack(trace, aKeys, bKeys, offset) {
    let x = aKeys.length;
    let y = bKeys.length;
    const ops = [];

    for (let d = trace.length - 1; d >= 0; d -= 1) {
      const v = trace[d];
      const k = x - y;
      let prevK;
      if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) {
        prevK = k + 1;
      } else {
        prevK = k - 1;
      }
      const prevX = v[offset + prevK];
      const prevY = prevX - prevK;

      while (x > prevX && y > prevY) {
        x -= 1;
        y -= 1;
        ops.push({ type: 'equal', aIndex: x, bIndex: y });
      }
      if (d > 0) {
        if (x === prevX) {
          y -= 1;
          ops.push({ type: 'insert', aIndex: x, bIndex: y });
        } else {
          x -= 1;
          ops.push({ type: 'delete', aIndex: x, bIndex: y });
        }
      }
    }
    ops.reverse();
    return ops;
  }

  function tokenizeWords(line) {
    if (!line) return [];
    const tokens = line.match(/[A-Za-z0-9_À-ÿ]+|\s+|[^\sA-Za-z0-9_À-ÿ]/g);
    return tokens || [];
  }

  function diffWords(oldLine, newLine, opts) {
    const aTokens = tokenizeWords(oldLine);
    const bTokens = tokenizeWords(newLine);
    const aKeys = aTokens.map((t) => (opts && opts.ignoreCase ? t.toLowerCase() : t));
    const bKeys = bTokens.map((t) => (opts && opts.ignoreCase ? t.toLowerCase() : t));

    if (aTokens.length + bTokens.length > 400) {
      return {
        oldParts: [{ text: oldLine, type: 'delete' }],
        newParts: [{ text: newLine, type: 'insert' }],
      };
    }

    const ops = myersEditScript(aKeys, bKeys);
    const oldParts = [];
    const newParts = [];

    function pushPart(list, text, type) {
      if (!text) return;
      const last = list[list.length - 1];
      if (last && last.type === type) {
        last.text += text;
      } else {
        list.push({ text, type });
      }
    }

    for (let i = 0; i < ops.length; i += 1) {
      const op = ops[i];
      if (op.type === 'equal') {
        pushPart(oldParts, aTokens[op.aIndex], 'equal');
        pushPart(newParts, bTokens[op.bIndex], 'equal');
      } else if (op.type === 'delete') {
        pushPart(oldParts, aTokens[op.aIndex], 'delete');
      } else if (op.type === 'insert') {
        pushPart(newParts, bTokens[op.bIndex], 'insert');
      }
    }

    return { oldParts, newParts };
  }

  function diffLines(oldText, newText, options) {
    const opts = options || {};
    const aLines = splitLines(oldText);
    const bLines = splitLines(newText);
    const aKeys = aLines.map((l) => normalizeLine(l, opts));
    const bKeys = bLines.map((l) => normalizeLine(l, opts));
    const ops = myersEditScript(aKeys, bKeys);

    const entries = [];
    let i = 0;
    let added = 0;
    let removed = 0;

    while (i < ops.length) {
      if (ops[i].type === 'equal') {
        entries.push({
          type: 'equal',
          oldNo: ops[i].aIndex + 1,
          newNo: ops[i].bIndex + 1,
          oldText: aLines[ops[i].aIndex],
          newText: bLines[ops[i].bIndex],
          oldParts: null,
          newParts: null,
        });
        i += 1;
        continue;
      }

      const dels = [];
      const ins = [];
      while (i < ops.length && ops[i].type !== 'equal') {
        if (ops[i].type === 'delete') {
          dels.push(ops[i]);
          removed += 1;
        } else {
          ins.push(ops[i]);
          added += 1;
        }
        i += 1;
      }

      const pairCount = Math.min(dels.length, ins.length);
      for (let p = 0; p < pairCount; p += 1) {
        const oldLine = aLines[dels[p].aIndex];
        const newLine = bLines[ins[p].bIndex];
        const words = diffWords(oldLine, newLine, opts);
        entries.push({
          type: 'change',
          oldNo: dels[p].aIndex + 1,
          newNo: ins[p].bIndex + 1,
          oldText: oldLine,
          newText: newLine,
          oldParts: words.oldParts,
          newParts: words.newParts,
        });
      }

      for (let p = pairCount; p < dels.length; p += 1) {
        entries.push({
          type: 'delete',
          oldNo: dels[p].aIndex + 1,
          newNo: null,
          oldText: aLines[dels[p].aIndex],
          newText: null,
          oldParts: null,
          newParts: null,
        });
      }

      for (let p = pairCount; p < ins.length; p += 1) {
        entries.push({
          type: 'insert',
          oldNo: null,
          newNo: ins[p].bIndex + 1,
          oldText: null,
          newText: bLines[ins[p].bIndex],
          oldParts: null,
          newParts: null,
        });
      }
    }

    const hunks = [];
    let inHunk = false;
    for (let idx = 0; idx < entries.length; idx += 1) {
      const changed = entries[idx].type !== 'equal';
      if (changed && !inHunk) {
        hunks.push({ startIndex: idx, endIndex: idx, type: entries[idx].type });
        inHunk = true;
      } else if (changed && inHunk) {
        hunks[hunks.length - 1].endIndex = idx;
      } else {
        inHunk = false;
      }
    }

    return {
      entries,
      hunks,
      stats: {
        added,
        removed,
        changed: entries.filter((e) => e.type === 'change').length,
        totalOld: aLines.length,
        totalNew: bLines.length,
        hunkCount: hunks.length,
      },
    };
  }

  ns.splitLines = splitLines;
  ns.myersEditScript = myersEditScript;
  ns.diffWords = diffWords;
  ns.diffLines = diffLines;
})(window);
