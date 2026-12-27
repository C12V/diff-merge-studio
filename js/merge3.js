(function (global) {
  'use strict';

  const ns = (global.DiffMergeStudio = global.DiffMergeStudio || {});

  function arraysEqual(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function extractEdits(baseLines, targetLines) {
    const ops = ns.myersEditScript(baseLines, targetLines);
    const regions = [];
    let i = 0;

    while (i < ops.length) {
      if (ops[i].type === 'equal') {
        i += 1;
        continue;
      }
      let baseStart = ops[i].aIndex;
      let baseEnd = ops[i].aIndex;
      const lines = [];

      while (i < ops.length && ops[i].type !== 'equal') {
        if (ops[i].type === 'delete') {
          baseEnd = Math.max(baseEnd, ops[i].aIndex + 1);
        } else {
          lines.push(targetLines[ops[i].bIndex]);
        }
        i += 1;
      }
      regions.push({ baseStart, baseEnd, lines });
    }
    return regions;
  }

  function merge3Way(baseText, localText, remoteText) {
    const base = ns.splitLines(baseText);
    const local = ns.splitLines(localText);
    const remote = ns.splitLines(remoteText);

    const localEdits = extractEdits(base, local);
    const remoteEdits = extractEdits(base, remote);

    const segments = [];
    let basePos = 0;
    let li = 0;
    let ri = 0;
    let conflictId = 1;
    let autoMerged = 0;

    function pushEqual(until) {
      if (until > basePos) {
        segments.push({
          type: 'equal',
          lines: base.slice(basePos, until),
        });
        basePos = until;
      }
    }

    function applyEdit(edit, source) {
      pushEqual(edit.baseStart);
      if (edit.lines.length > 0) {
        segments.push({
          type: 'auto',
          source,
          lines: edit.lines.slice(),
        });
      }
      autoMerged += 1;
      basePos = Math.max(basePos, edit.baseEnd);
    }

    while (li < localEdits.length || ri < remoteEdits.length) {
      const l = li < localEdits.length ? localEdits[li] : null;
      const r = ri < remoteEdits.length ? remoteEdits[ri] : null;

      if (l && !r) {
        applyEdit(l, 'local');
        li += 1;
        continue;
      }
      if (!l && r) {
        applyEdit(r, 'remote');
        ri += 1;
        continue;
      }

      if (l.baseEnd < r.baseStart) {
        applyEdit(l, 'local');
        li += 1;
        continue;
      }
      if (r.baseEnd < l.baseStart) {
        applyEdit(r, 'remote');
        ri += 1;
        continue;
      }

      // Two edits overlap or insert at the same base anchor.
      if (l.baseStart === r.baseStart && l.baseEnd === r.baseEnd && arraysEqual(l.lines, r.lines)) {
        applyEdit(l, 'both');
        li += 1;
        ri += 1;
        continue;
      }

      let start = Math.min(l.baseStart, r.baseStart);
      let end = Math.max(l.baseEnd, r.baseEnd);
      const localGroup = [l];
      const remoteGroup = [r];
      li += 1;
      ri += 1;

      let expanded = true;
      while (expanded) {
        expanded = false;
        while (li < localEdits.length && localEdits[li].baseStart <= end) {
          end = Math.max(end, localEdits[li].baseEnd);
          localGroup.push(localEdits[li]);
          li += 1;
          expanded = true;
        }
        while (ri < remoteEdits.length && remoteEdits[ri].baseStart <= end) {
          end = Math.max(end, remoteEdits[ri].baseEnd);
          remoteGroup.push(remoteEdits[ri]);
          ri += 1;
          expanded = true;
        }
      }

      pushEqual(start);

      function rebuild(group) {
        const out = [];
        let cursor = start;
        for (let i = 0; i < group.length; i += 1) {
          const e = group[i];
          if (e.baseStart > cursor) {
            out.push(...base.slice(cursor, e.baseStart));
          }
          out.push(...e.lines);
          cursor = Math.max(cursor, e.baseEnd);
        }
        if (end > cursor) {
          out.push(...base.slice(cursor, end));
        }
        return out;
      }

      const localLines = rebuild(localGroup);
      const remoteLines = rebuild(remoteGroup);

      if (arraysEqual(localLines, remoteLines)) {
        segments.push({
          type: 'auto',
          source: 'both',
          lines: localLines,
        });
        autoMerged += 1;
      } else {
        segments.push({
          id: 'conflict-' + conflictId,
          type: 'conflict',
          baseLines: base.slice(start, end),
          localLines,
          remoteLines,
          choice: null,
        });
        conflictId += 1;
      }

      basePos = end;
    }

    pushEqual(base.length);

    return {
      segments,
      stats: {
        autoMerged,
        conflicts: conflictId - 1,
      },
    };
  }

  function buildMergedText(result) {
    const out = [];
    for (let i = 0; i < result.segments.length; i += 1) {
      const seg = result.segments[i];
      if (seg.type === 'equal' || seg.type === 'auto') {
        out.push(...seg.lines);
      } else if (seg.type === 'conflict') {
        if (seg.choice === 'local') {
          out.push(...seg.localLines);
        } else if (seg.choice === 'remote') {
          out.push(...seg.remoteLines);
        } else if (seg.choice === 'both') {
          out.push(...seg.localLines, ...seg.remoteLines);
        } else {
          out.push('<<<<<<< LOCAL');
          out.push(...seg.localLines);
          out.push('=======');
          out.push(...seg.remoteLines);
          out.push('>>>>>>> REMOTO');
        }
      }
    }
    return out.join('\n');
  }

  ns.merge3Way = merge3Way;
  ns.buildMergedText = buildMergedText;
})(window);
