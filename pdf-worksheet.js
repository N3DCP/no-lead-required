// --- Typing and graphs on top of a PDF worksheet ---
// Pages are drawn with PDF.js. Each answer is a <math-field> placed by
// percentage, so it stays put at any screen or print size.
// A graph is a figure on the same page, placed by percentage the same way.
// The PDF bytes are stored in IndexedDB. Answers and graphs stay in localStorage,
// keyed by a SHA-256 of those bytes, so restore can reopen the same file.
(() => {
  // PDF.js 4.10.38 lives in vendor/ so opening a PDF does not need the internet.
  // A module import needs a full address or a path that starts with ./ 
  const pageUrl = new URL(location.href);
  if (!pageUrl.pathname.endsWith('/')) {
    pageUrl.pathname = /\.[a-z0-9]+$/i.test(pageUrl.pathname)
      ? pageUrl.pathname.replace(/[^/]+$/, '')
      : pageUrl.pathname + '/';
  }
  const PDFJS = new URL('vendor/pdfjs/', pageUrl).href;
  const holder = document.getElementById('pdfPages');
  const picker = document.getElementById('pdfIn');
  let storeKey = '';
  let sheetTitle = '';                 // tab title to restore on close
  let loading = false;                 // true while Undo or restore is putting answers back
  let lastPage = null;                 // page that last had focus, until the person scrolls away by mouse or touch
  let saveFailed = false;              // true once the person has been told
  let saveWarning = null;

  // Current answer boxes, as plain data
  function snapshotBoxes() {
    return [...holder.querySelectorAll('math-field')].map(f => ({
      page: Number(f.parentNode.dataset.page), x: Number(f.dataset.x), y: Number(f.dataset.y), value: f.value
    }));
  }

  // Current PDF graphs, including where each one sits on its page
  function snapshotGraphs() {
    return [...holder.querySelectorAll('figure.pdf-graph')].map(fig => {
      const saved = {
        ...fig.graph,
        page: Number(fig.parentNode.dataset.page),
        x: Number(fig.dataset.x),
        y: Number(fig.dataset.y)
      };
      // A graph that had to shrink to fit keeps that width after close and reopen.
      if (fig.style.width) saved.width = fig.style.width;
      return saved;
    });
  }

  // Answers and graphs together, so Undo, close, and backup keep both
  function snapshot() {
    return { boxes: snapshotBoxes(), graphs: snapshotGraphs() };
  }

  // A PDF already saved in this browser may still be a list of answer boxes.
  // Newer saves are { boxes, graphs }. Either form can be put back on the page.
  function pdfWorkFrom(saved) {
    if (Array.isArray(saved)) return { boxes: saved, graphs: [] };
    if (!saved || typeof saved !== 'object') return { boxes: [], graphs: [] };
    return {
      boxes: Array.isArray(saved.boxes) ? saved.boxes : [],
      graphs: Array.isArray(saved.graphs) ? saved.graphs : []
    };
  }

  // Save the answers and graphs for this PDF
  function saveBoxes() {
    if (!storeKey) return;
    try {
      localStorage.setItem(storeKey, JSON.stringify(snapshot()));
      saveFailed = false;
      clearTimeout(saveWarning);
    } catch (e) {
      // Every key saves, and the next key cuts off speech. So wait for a pause in typing,
      // then say this once until a save works again.
      clearTimeout(saveWarning);
      if (!saveFailed) saveWarning = setTimeout(() => {
        saveFailed = true;
        announce('Could not save. Print to PDF before closing.');
      }, 1000);
    }
    if (!loading) document.dispatchEvent(new Event('nlr-pdf-changed'));
  }

  // Position a box by percentage, kept inside the page
  function place(f, x, y) {
    f.dataset.x = Math.max(0, Math.min(90, x));
    f.dataset.y = Math.max(0, Math.min(97, y));
    f.style.left = f.dataset.x + '%';
    f.style.top = f.dataset.y + '%';
  }

  // Where an item sits on its page, as percentages of the page.
  function boxOnPage(page, el) {
    const p = page.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (!p.width || !p.height) return { x: 0, y: 0, w: 0, h: 0 };
    return {
      x: (r.left - p.left) / p.width * 100,
      y: (r.top - p.top) / p.height * 100,
      w: r.width / p.width * 100,
      h: r.height / p.height * 100
    };
  }

  function boxesOverlap(a, b) {
    const gap = 1;
    return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
  }

  // True when this rectangle covers an answer, or a graph including its caption and Remove button.
  function coversWork(page, box, ignore) {
    return [...page.querySelectorAll('math-field, figure.pdf-graph')]
      .some(el => el !== ignore && boxesOverlap(box, boxOnPage(page, el)));
  }

  // Keep a graph on its page, including the caption and Remove button.
  function placeGraph(fig, x, y) {
    const page = fig.parentNode;
    fig.style.left = x + '%';
    fig.style.top = y + '%';
    const box = page && page.classList?.contains('page') ? boxOnPage(page, fig) : { w: 46, h: 42 };
    const left = Math.max(0, Math.min(Math.max(0, 100 - box.w), x));
    const top = Math.max(0, Math.min(Math.max(0, 100 - box.h), y));
    fig.dataset.x = left;
    fig.dataset.y = top;
    fig.style.left = left + '%';
    fig.style.top = top + '%';
  }

  // The page new work goes on: the one last focused if it is still on screen, or the first one on screen.
  // Two pages can be on screen at once, so position alone would pick the wrong one for a keyboard user.
  function visiblePage() {
    if (lastPage?.isConnected) {
      const r = lastPage.getBoundingClientRect();
      if (r.bottom > 120 && r.top < holder.parentNode.getBoundingClientRect().bottom) return lastPage;
    }
    return [...holder.children].find(p => p.getBoundingClientRect().bottom > 120) || holder.lastElementChild;
  }
  const pageImage = page => page.querySelector('canvas');

  // MathLive keeps focusin from bubbling, so listen on the way down
  holder.addEventListener('focusin', e => {
    lastPage = e.target.closest('.page');
    const el = e.target;
    const isPage = el === pageImage(lastPage);
    // A click on a page must not scroll it, or the answer lands in the wrong place
    if (isPage && !el.matches(':focus-visible')) return;
    // MathLive scrolls back to the answer a key press is leaving, so check after it is done
    setTimeout(() => {
      if (document.activeElement !== el) return;
      const view = holder.parentNode.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (isPage && (r.top > view.top + view.height / 2 || r.bottom < view.top + view.height / 4)) {
        el.scrollIntoView({ block: 'start' });
      } else if (r.bottom < view.top || r.top > view.bottom) el.scrollIntoView({ block: 'nearest' });
    }, 0);
  }, true);
  ['wheel', 'touchmove'].forEach(type => holder.addEventListener(type, () => { lastPage = null; }, { passive: true }));

  // Page Down and Page Up go to the next or previous page. Enter on a page adds an answer there.
  document.addEventListener('keydown', e => {
    if (!document.body.classList.contains('pdf-open') || document.querySelector('dialog[open]')) return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.target.closest?.('input, textarea, select')) return;
    const step = { PageDown: 1, PageUp: -1 }[e.key];
    if (step) {
      const pages = [...holder.children];
      const at = pages.indexOf(visiblePage());
      const page = pages[at + step] || pages[at];
      // Let go of the answer on the page being left, so the toolbar acts on this page
      active = null;
      page.scrollIntoView({ block: 'start' });
      pageImage(page).focus({ preventScroll: true });
    } else if (e.key === 'Enter' && e.target.matches?.('.page canvas')) {
      addAnswer();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  // Alt and an arrow key move an answer or graph. Shift takes bigger steps, so crossing a page is not dozens of presses.
  function moveStep(e) {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    return e.altKey && move ? move.map(n => n * (e.shiftKey ? 10 : 1)) : null;
  }

  // Hidden worksheet lines can keep the math keyboard, so release them first
  function releaseSheetFields() {
    document.querySelectorAll('#sheet math-field').forEach(f => f.blur());
  }

  // Create an answer box; Alt+arrows move it, and Backspace or Delete removes it once it is empty
  function addBox(page, x, y, value = '') {
    const f = document.createElement('math-field');
    page.appendChild(f);
    f.mathVirtualKeyboardPolicy = matchMedia('(pointer: coarse)').matches ? 'auto' : 'manual';  // touch: open on tap. Load-time open or closed is set in script.js.
    f.mathModeSpace = '\\:';
    f.value = value;
    place(f, x, y);
    f.setAttribute('aria-label', 'Answer on page ' + page.dataset.page + '. Alt plus arrow keys moves it.');
    // Same page colors as a typed line. The menu's own Background option only highlights math.
    if (typeof colorMenu === 'function') {
      f.menuItems = [
        ...f.menuItems.filter(item => item.id !== 'background-color'),
        colorMenu('page-color', 'Background color', 'page'),
        colorMenu('sheet-color', 'Worksheet color', 'paper')
      ];
    }
    // Naming lives in script.js. The guard keeps a PDF box from failing if that name is missing.
    if (typeof nameMathField === 'function') nameMathField(f);
    f.addEventListener('focusin', () => {
      releaseSheetFields();
      active = f;
      // Naming lives in script.js. Keep the guard in case that name is missing.
      if (typeof nameMathField === 'function') nameMathField(f);
      // Mouse keys type through the keyboard connection, which drops when focus moves
      if (window.mathVirtualKeyboard?.visible) window.mathVirtualKeyboard.connect();
    });
    f.addEventListener('input', saveBoxes);
    // Same full-step Add row as the worksheet, when the cursor is in a long-division template
    const run = f.executeCommand.bind(f);
    f.executeCommand = (sel, ...rest) => {
      const name = Array.isArray(sel) ? sel[0] : sel;
      if ((name === 'addRowAfter' || name === 'add-row-after') && isLongDiv(f)) return addLongDivStep(f);
      return run(sel, ...rest);
    };
    f.addEventListener('keydown', e => {
      const move = moveStep(e);
      if (move) {
        place(f, Number(f.dataset.x) + move[0], Number(f.dataset.y) + move[1]);
        f.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && f.mode !== 'latex') {
        // Enter adds another answer, the same way it adds a line on a typed worksheet
        addAnswer(f);
        e.preventDefault();
        e.stopPropagation();
        return;
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && f.value === '') {
        f.remove();
        // Stay on this page. Moving to another answer would let a held Backspace erase that one too.
        pageImage(page).focus({ preventScroll: true });
        announce('Answer box removed');
      } else return;
      e.preventDefault();
      e.stopPropagation();
      saveBoxes();
    }, { capture: true });
    // Arrow keys move between answers on this PDF, the same way they move between typed lines
    f.addEventListener('move-out', e => {
      // Reading order, because answers can be added or moved in any order
      const boxes = [...holder.querySelectorAll('math-field')].sort((a, b) =>
        a.parentNode.dataset.page - b.parentNode.dataset.page || a.dataset.y - b.dataset.y || a.dataset.x - b.dataset.x);
      const d = e.detail.direction;
      const back = d === 'upward' || d === 'backward';
      const target = boxes[boxes.indexOf(f) + (back ? -1 : 1)];
      if (target) { e.preventDefault(); go(target, back); }
    });
    return f;
  }

  // Measure the toolbar so the PDF sheet can stop above it.
  function fitPdfChrome() {
    const bar = document.querySelector('.toolbar');
    if (!bar || !document.body.classList.contains('pdf-open')) return;
    const height = bar.offsetHeight + 'px';
    if (document.body.style.getPropertyValue('--toolbar-h') === height) return;
    document.body.style.setProperty('--toolbar-h', height);
  }

  // True when this rectangle covers printed words.
  function spotTaken(page, x, y, w, h) {
    const canvas = page.querySelector('canvas');
    if (!canvas) return false;
    try {
      const sx = Math.max(0, Math.floor(x / 100 * canvas.width));
      const sy = Math.max(0, Math.floor(y / 100 * canvas.height));
      const sw = Math.max(1, Math.min(canvas.width - sx, Math.ceil(w / 100 * canvas.width)));
      const sh = Math.max(1, Math.min(canvas.height - sy, Math.ceil(h / 100 * canvas.height)));
      const data = canvas.getContext('2d').getImageData(sx, sy, sw, sh).data;
      let ink = 0, seen = 0;
      // Step across the sample so a large page stays quick to scan.
      for (let i = 0; i < data.length; i += 16) {
        seen++;
        if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) ink++;
      }
      return seen > 0 && ink / seen > 0.012;
    } catch (e) {
      return false;
    }
  }

  // Pick a clear place for "box", a new answer. Prefer just below the answer Enter came from,
  // then look down the page from there, or from "top", before going back to the start.
  // Returns null when answers and graphs fill the page.
  function clearSpot(page, box, after, top = 0) {
    const size = boxOnPage(page, box);
    // Wide enough for a short equation. Touch buttons can make a box much taller than its text.
    const w = Math.max(24, size.w), h = Math.max(6, size.h);
    const near = after && {
      x: Math.min(74, Math.max(2, Number(after.dataset.x) || 8)),
      y: Math.min(90, (Number(after.dataset.y) || 0) + Math.max(7, boxOnPage(page, after).h + 1.1))
    };
    const start = near ? near.y : top;
    const rows = Array.from({ length: 42 }, (_, i) => 8 + i * 2);
    const order = [...rows.filter(y => y >= start), ...rows.filter(y => y < start)];
    const find = (w, h, { offWords, offTextRows }) => {
      // The math sits in the middle of the box, so only that band has to miss the printed words
      const onWords = (x, y, wide) => spotTaken(page, x, y + (h - 6) / 2, wide, 6);
      const fits = (x, y) => x >= 2 && y >= 2 && x + w <= 98 && y + h <= 96
        && !coversWork(page, { x, y, w, h }, box)
        && !(offWords && onWords(x, y, w));
      if (near && fits(near.x, near.y)) return near;
      for (const y of order) {
        // Stay off a row that already has assignment text, so the box does not sit on the words.
        if (offTextRows && onWords(4, y, 90)) continue;
        for (let x = 4; x + w <= 98; x += 3) {
          if (fits(x, y)) return { x, y };
        }
      }
      return null;
    };
    // A crowded or scanned page may have no blank paper left. Then cover the page picture,
    // but never an answer or graph.
    return find(w, h, { offWords: true, offTextRows: true })
      || find(w, h, { offWords: true })
      || find(w, h, {})
      || find(size.w, size.h, {});
  }

  // Add an answer on the page on screen. New line and Enter use this while a PDF is open.
  function addAnswer(after) {
    const page = (after && after.parentNode && after.parentNode.classList?.contains('page'))
      ? after.parentNode
      : visiblePage();
    if (!page) return null;
    // On a page reached with the keyboard, start from the part that is on screen
    let top = 0;
    if (document.activeElement === pageImage(page)) {
      const r = page.getBoundingClientRect();
      top = (holder.parentNode.getBoundingClientRect().top - r.top) / r.height * 100;
    }
    const box = addBox(page, 0, 0);
    const spot = clearSpot(page, box, after, top);
    if (!spot) {
      box.remove();
      announce('No clear space left on this page. Move or delete an answer first.');
      return null;
    }
    place(box, spot.x, spot.y);
    // A new box takes focus a moment later. Leave the page now, or each quick key would start another answer.
    pageImage(page).blur();
    go(box);
    saveBoxes();
    announce('Answer box added');
    box.scrollIntoView({ block: 'nearest' });
    return box;
  }

  // Clear this PDF's answers and graphs. The typed worksheet underneath stays as it is.
  function clearPdf() {
    holder.querySelectorAll('math-field, figure.pdf-graph').forEach(el => el.remove());
    active = null;
    saveBoxes();
    announce('PDF answers and graphs cleared');
  }

  // Draw one graph on a PDF page. Drag it, or use Alt and the arrow keys, to move it.
  function mountGraph(page, x, y, spec) {
    if (!page || typeof drawGraph !== 'function' || typeof describe !== 'function') return null;
    const g = {
      eq: spec.eq || '',
      pts: spec.pts || '',
      join: !!spec.join,
      dotted: !!spec.dotted
    };
    if (Array.isArray(spec.view)) g.view = spec.view;
    if (spec.width) g.width = spec.width;
    // Geometry data stays with the figure so a PDF save, Undo, and backup can put it back
    if (spec.kind === 'geometry' || spec.geo) {
      g.kind = 'geometry';
      g.geo = typeof cleanGeo === 'function' ? cleanGeo(spec.geo) : spec.geo;
    }
    // Shading stays last, as it is on a graph being edited. Undo compares saved text, so another order would look like an edit.
    if (spec.shade) g.shade = spec.shade;
    let svg;
    try { svg = drawGraph(g); }
    catch (e) { return null; }
    const fig = document.createElement('figure');
    fig.className = 'pdf-graph';
    fig.tabIndex = 0;
    fig.innerHTML = svg + '<figcaption></figcaption><button type="button" class="graph-remove">Remove graph</button>';
    fig.querySelector('figcaption').textContent = describe(g);
    const drawn = fig.querySelector('svg');
    drawn.setAttribute('role', 'img');
    drawn.setAttribute('aria-label', describe(g));
    fig.setAttribute('aria-label', describe(g) + ' on page ' + page.dataset.page + '. Drag, or Alt plus arrow keys, to move it.');
    fig.querySelector('.graph-remove').setAttribute('aria-label', 'Remove ' + describe(g));
    fig.graph = g;
    if (g.width) fig.style.width = g.width;
    page.appendChild(fig);
    if (typeof decorateGraph === 'function') decorateGraph(fig);
    placeGraph(fig, Number(x) || 0, Number(y) || 0);
    fig.querySelector('.graph-remove').addEventListener('click', e => {
      e.stopPropagation();
      const gone = describe(g);
      fig.remove();
      // detail is 0 when the button was pressed from the keyboard, which would otherwise lose its place
      if (e.detail === 0) pageImage(page).focus({ preventScroll: true });
      saveBoxes();
      announce(gone + ' removed');
    });
    // Dragging must not also click the page and add an answer box
    fig.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      // While plotting, a tap places a point and the graph stays where it is
      if (fig.classList.contains('plotting')) return;
      e.preventDefault();
      e.stopPropagation();
      fig.focus();
      const startX = e.clientX, startY = e.clientY;
      const origX = Number(fig.dataset.x), origY = Number(fig.dataset.y);
      const pageBox = page.getBoundingClientRect();
      fig.setPointerCapture(e.pointerId);
      const move = ev => {
        placeGraph(fig,
          origX + (ev.clientX - startX) / pageBox.width * 100,
          origY + (ev.clientY - startY) / pageBox.height * 100);
      };
      const up = ev => {
        fig.releasePointerCapture(ev.pointerId);
        fig.removeEventListener('pointermove', move);
        fig.removeEventListener('pointerup', up);
        fig.removeEventListener('pointercancel', up);
        saveBoxes();
      };
      fig.addEventListener('pointermove', move);
      fig.addEventListener('pointerup', up);
      fig.addEventListener('pointercancel', up);
    });
    fig.addEventListener('keydown', e => {
      const move = moveStep(e);
      if (move && fig.classList.contains('plotting')) {
        announce('Choose Done before moving the graph');
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (move) {
        placeGraph(fig, Number(fig.dataset.x) + move[0], Number(fig.dataset.y) + move[1]);
        fig.scrollIntoView({ block: 'nearest' });
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && document.activeElement === fig && !fig.classList.contains('plotting')) {
        const gone = describe(g);
        fig.remove();
        pageImage(page).focus({ preventScroll: true });
        announce(gone + ' removed');
      } else return;
      e.preventDefault();
      e.stopPropagation();
      saveBoxes();
    });
    return fig;
  }

  // Put a new graph where its picture, caption, and Remove button stay clear
  // of other answers and graphs. If the usual size will not fit, use a narrower graph.
  // A finished figure already has its real caption, so keep that height when moving it.
  // nearest keeps a moved figure close to where it already sits, so two large figures
  // are not sent to the top of the page where the upper one can be cut off.
  function settleGraph(fig, preferX, preferY, useCurrentCaption, nearest) {
    const page = fig.parentNode;
    const tryAt = (x, y) => {
      fig.style.left = x + '%';
      fig.style.top = y + '%';
      const box = boxOnPage(page, fig);
      if (box.w <= 0 || box.h <= 0) return false;
      if (box.x < 0.5 || box.y < 0.5 || box.x + box.w > 99.5 || box.y + box.h > 99.5) return false;
      if (coversWork(page, box, fig) || spotTaken(page, box.x, box.y, box.w, box.h)) return false;
      placeGraph(fig, box.x, box.y);
      return true;
    };
    const scan = () => {
      if (tryAt(preferX, preferY)) return true;
      const spots = [];
      for (let y = 2; y <= 80; y += 2) {
        for (let x = 2; x <= 70; x += 2) spots.push([x, y]);
      }
      if (nearest) {
        spots.sort((a, b) => {
          const da = (a[0] - preferX) ** 2 + (a[1] - preferY) ** 2;
          const db = (b[0] - preferX) ** 2 + (b[1] - preferY) ** 2;
          return da - db;
        });
      }
      return spots.some(([x, y]) => tryAt(x, y));
    };
    const fit = () => {
      if (scan()) return true;
      for (let width = 42; width >= 30; width -= 2) {
        fig.style.width = width + '%';
        fig.graph.width = width + '%';
        if (scan()) return true;
      }
      return false;
    };
    // A blank grid gets a longer caption once it has points, so look first for a place with room for one
    if (!useCurrentCaption && !fig.graph.eq && !fig.graph.pts) {
      const caption = fig.querySelector('figcaption'), short = caption.textContent;
      caption.textContent = fig.graph.kind === 'geometry'
        ? describe({ kind: 'geometry', geo: { points: [{ n: 'A', x: -5, y: -5 }, { n: 'B', x: 5, y: -5 }, { n: 'C', x: 0, y: 5 }], segs: [{ a: 'A', b: 'B' }, { a: 'B', b: 'C' }, { a: 'C', b: 'A' }], lines: [], rays: [], circles: [], angles: [], tris: [{ a: 'A', b: 'B', c: 'C' }], marks: [{ kind: 'len', a: 'A', b: 'B' }], labels: [] } })
        : describe({ eq: '', pts: '(-5, -5) (-5, 5) (5, 5)', join: true, dotted: true, shade: 'above' });
      const roomy = fit();
      caption.textContent = short;
      if (roomy) return;
      fig.style.width = '';
      delete fig.graph.width;
    }
    if (fit()) return;
    placeGraph(fig, preferX, preferY);
  }

  // A geometry caption is long. If two graphs share a place, the captions run together
  // and pieces of text sit beside the figure. Move a graph that covers another so each caption stays one block.
  function clearCaptionOverlap(page) {
    if (!page?.classList?.contains('page')) return;
    const figs = [...page.querySelectorAll('figure.pdf-graph')];
    const overlaps = fig => {
      const box = boxOnPage(page, fig);
      return figs.some(other => other !== fig && other.isConnected && boxesOverlap(box, boxOnPage(page, other)));
    };
    if (!figs.some(fig => fig.graph?.kind === 'geometry' && overlaps(fig))) return;
    const placeClear = fig => settleGraph(fig, Number(fig.dataset.x) || 0, Number(fig.dataset.y) || 0, true, true);
    figs.forEach(fig => { if (overlaps(fig)) placeClear(fig); });
    for (let i = 0; i < figs.length; i++) {
      for (let j = i + 1; j < figs.length; j++) {
        const earlier = figs[i], later = figs[j];
        if (!earlier.isConnected || !later.isConnected) continue;
        if (!boxesOverlap(boxOnPage(page, earlier), boxOnPage(page, later))) continue;
        // The later graph can block every free place. Hide it, move the earlier graph, then place the later one again.
        const display = later.style.display;
        later.style.display = 'none';
        placeClear(earlier);
        later.style.display = display;
        placeClear(later);
      }
    }
    // Keep each figure, including its caption and Remove button, inside the page after a move.
    figs.forEach(fig => {
      if (fig.isConnected) placeGraph(fig, Number(fig.dataset.x) || 0, Number(fig.dataset.y) || 0);
    });
  }

  // Add a graph from the Graph window. It sits near the focused answer when there is one.
  function addGraph(spec) {
    const field = active && active.isConnected && active.closest('#pdfPages') ? active : null;
    const page = field ? field.parentNode : visiblePage();
    if (!page) return null;
    const x = field ? Number(field.dataset.x) + 6 : 28;
    const y = field ? Number(field.dataset.y) + 8 : 28;
    const fig = mountGraph(page, x, y, spec);
    if (fig) {
      settleGraph(fig, x, y);
      clearCaptionOverlap(page);
      saveBoxes();
      fig.focus();
      fig.scrollIntoView({ block: 'nearest' });
    }
    return fig;
  }

  // Put saved answers and graphs back onto the open pages
  function applyBoxes(saved) {
    const work = pdfWorkFrom(saved);
    // Every box is rebuilt, so remember which answer was selected. Typing then carries on in it.
    const before = [...holder.querySelectorAll('math-field')];
    const at = before.indexOf(active);
    const { page, x, y } = at < 0 ? {} : snapshotBoxes()[at];
    loading = true;
    holder.querySelectorAll('math-field, figure.pdf-graph').forEach(el => el.remove());
    work.boxes.forEach(b => holder.children[b.page - 1] && addBox(holder.children[b.page - 1], b.x, b.y, b.value));
    work.graphs.forEach(g => holder.children[g.page - 1] && mountGraph(holder.children[g.page - 1], g.x, g.y, g));
    [...holder.children].forEach(clearCaptionOverlap);
    const now = [...holder.querySelectorAll('math-field')];
    const same = snapshotBoxes().findIndex(b => b.page === page && b.x === x && b.y === y);
    active = now[same] || (now.length === before.length && now[at]) || null;
    saveBoxes();
    loading = false;
  }

  // Load one classic script. Used when the page was opened as a file,
  // because browsers block module imports from a file URL.
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Could not load ' + src));
      document.head.appendChild(script);
    });
  }

  // A double-clicked page cannot import PDF.js modules or fetch font files.
  // Load the classic builds and the packed fonts instead.
  async function loadPdfLibrary() {
    if (location.protocol !== 'file:') {
      const pdfjs = await import(PDFJS + 'build/pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'build/pdf.worker.min.mjs';
      return pdfjs;
    }
    if (!globalThis.pdfjsLib) {
      await loadScript(PDFJS + 'build/file-data.js');
      await loadScript(PDFJS + 'build/pdf.worker.file.js');
      await loadScript(PDFJS + 'build/pdf.file.js');
    }
    return globalThis.pdfjsLib;
  }

  // Answers belong to a hash of the PDF bytes, so two files with the same
  // name and size stay separate. Older saves used the file name and size.
  // If that older save is still here, move it onto the hash when this file opens.
  async function pdfAnswerKey(file, data) {
    const key = KEY + '-pdf:' + await sha256Bytes(data);
    const oldKey = KEY + '-pdf:' + file.name + ':' + file.size;
    try {
      if (localStorage.getItem(key) == null) {
        const old = localStorage.getItem(oldKey);
        if (old != null) localStorage.setItem(key, old);
      }
      // Drop the old name-and-size key so a different PDF with that name and
      // size does not pick up these answers. Keep the old key if the hash save failed.
      if (oldKey !== key && localStorage.getItem(key) != null) localStorage.removeItem(oldKey);
    } catch (e) {}
    return key;
  }

  // Remember this PDF so a later backup can include the file, and so restore can reopen it.
  // Returns a warning to speak when the browser could not keep it.
  async function rememberPdf(name, data) {
    if (!window.pdfFiles) return '';
    try {
      const hash = await sha256Bytes(data);
      await window.pdfFiles.save(hash, name, data);
      try { localStorage.setItem(KEY + '-pdf-open', hash); } catch (e) {}
      return '';
    } catch (e) {
      return '. This browser could not keep the file for backups.';
    }
  }

  // Fill the Worksheets list of PDFs already stored in this browser
  async function refreshSavedPdfs() {
    const box = document.getElementById('savedPdfs');
    const buttons = document.getElementById('savedPdfButtons');
    if (!box || !buttons || !window.pdfFiles) return;
    let files = [];
    try { files = await window.pdfFiles.list(); } catch (e) { files = []; }
    buttons.replaceChildren();
    files.forEach(rec => {
      if (!rec || !rec.hash) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool';
      btn.textContent = 'Open ' + (rec.name || 'PDF worksheet');
      btn.addEventListener('click', async () => {
        document.getElementById('sheetBox')?.close();
        try { await openStored(rec.hash); }
        catch (e) { console.error(e); alert('Could not open that PDF'); }
      });
      buttons.append(btn);
    });
    box.hidden = !files.length;
  }

  // Reopen a PDF already stored in this browser, without asking for the file
  async function openStored(hash) {
    const rec = await window.pdfFiles.read(hash);
    if (!rec || !rec.bytes) throw new Error('That PDF is not stored here.');
    const name = rec.name || 'worksheet.pdf';
    const file = typeof File === 'function'
      ? new File([rec.bytes], name, { type: 'application/pdf' })
      : { name, arrayBuffer: async () => rec.bytes.slice(0) };
    await openPdf(file);
  }

  // Draw each page, then bring back saved answers and graphs
  async function openPdf(file) {
    const pdfjs = await loadPdfLibrary();
    // Read the file once: the hash names the saved answers, and PDF.js draws the pages.
    // Copy the bytes before PDF.js, because that library may take ownership of the buffer.
    const data = await file.arrayBuffer();
    const answerKey = await pdfAnswerKey(file, data);
    const doc = await pdfjs.getDocument({
      data: data.slice(0),
      standardFontDataUrl: PDFJS + 'standard_fonts/',
      // Vendor character maps are packed .bcmap files
      cMapUrl: PDFJS + 'cmaps/', cMapPacked: true
    }).promise;

    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const pdfPage = await doc.getPage(n);
      const viewport = pdfPage.getViewport({ scale: 2 });   // 2x keeps print sharp
      const page = document.createElement('div');
      const canvas = document.createElement('canvas');
      page.className = 'page';
      page.dataset.page = n;
      page.style.setProperty('--ratio', viewport.width / viewport.height);
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.setAttribute('role', 'img');
      const words = (await pdfPage.getTextContent()).items.map(i => i.str).join(' ');
      canvas.setAttribute('aria-label', 'Page ' + n + '. ' + words);
      // Tab can land on the page so a screen reader can read the worksheet text
      canvas.tabIndex = 0;
      await pdfPage.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      page.appendChild(canvas);
      canvas.addEventListener('click', e => {
        const r = canvas.getBoundingClientRect();
        go(addBox(page, (e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100 - 1.5));
        saveBoxes();
      });
      pages.push(page);
    }

    holder.replaceChildren(...pages);
    if (!document.body.classList.contains('pdf-open')) {
      sheetTitle = document.getElementById('docTitle')?.value || 'Untitled';
    }
    const pdfTab = file.name.replace(/\.pdf$/i, '') || 'PDF worksheet';
    if (window.setSheetTabTitle) setSheetTabTitle(pdfTab);
    else document.title = pdfTab + ' - ' + SITE_NAME;
    document.body.classList.add('pdf-open');
    fitPdfChrome();
    const heading = document.getElementById('docTitle');
    if (heading) heading.value = file.name.replace(/\.pdf$/i, '') || 'PDF worksheet';
    active = null;
    lastPage = null;
    // Reopening the same file finds this hash. The bytes themselves are kept in IndexedDB.
    storeKey = answerKey;
    const warning = await rememberPdf(file.name || 'worksheet.pdf', data);
    refreshSavedPdfs();
    let saved = [];
    // Unreadable saved answers stay unused, and the PDF still opens.
    try { saved = JSON.parse(localStorage.getItem(storeKey)) || []; } catch (e) {}
    const work = pdfWorkFrom(saved);
    loading = true;
    work.boxes.forEach(b => pages[b.page - 1] && addBox(pages[b.page - 1], b.x, b.y, b.value));
    work.graphs.forEach(g => pages[g.page - 1] && mountGraph(pages[g.page - 1], g.x, g.y, g));
    const placed = JSON.stringify(snapshotGraphs());
    pages.forEach(clearCaptionOverlap);
    // Rewrite an older list of answers into the current save, including an empty graph list.
    // loading stays true so this rewrite is not a new Undo step.
    // A moved graph is saved too, so the next open keeps each caption clear.
    if ((Array.isArray(saved) && localStorage.getItem(storeKey) != null) || JSON.stringify(snapshotGraphs()) !== placed) saveBoxes();
    loading = false;
    announce('PDF opened, ' + pages.length + (pages.length === 1 ? ' page' : ' pages') + warning);
    document.dispatchEvent(new Event('nlr-pdf-opened'));
    releaseSheetFields();
    // Land on Add box so a keyboard user can start answering without a click
    document.getElementById('addBoxBtn').focus();
  }

  document.getElementById('openPdfBtn').addEventListener('click', () => picker.click());
  picker.addEventListener('change', async () => {
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    try { await openPdf(file); }
    catch (e) { console.error(e); alert('Could not open that PDF'); }
  });

  // Add box and New line put the answer in a clear place on the page
  document.getElementById('addBoxBtn').addEventListener('click', () => { addAnswer(); });
  // The toolbar grows when the math keyboard opens, so measure it again.
  window.addEventListener('resize', fitPdfChrome);
  new ResizeObserver(fitPdfChrome).observe(document.querySelector('.toolbar'));

  // Save the answers and graphs, then return to the typed worksheet. Switching worksheets uses this too.
  function closePdf() {
    if (!document.body.classList.contains('pdf-open')) return;
    saveBoxes();
    holder.replaceChildren();
    document.body.classList.remove('pdf-open');
    if (window.setSheetTabTitle) setSheetTabTitle(sheetTitle);
    else document.title = sheetTitle;
    storeKey = '';
    try { localStorage.removeItem(KEY + '-pdf-open'); } catch (e) {}
    go(lastLine());
    announce('PDF closed');
    document.dispatchEvent(new Event('nlr-pdf-closed'));
    refreshSavedPdfs();
  }

  // Return to the normal worksheet
  document.getElementById('closePdfBtn').addEventListener('click', closePdf);

  document.getElementById('sheetsBtn')?.addEventListener('click', () => { refreshSavedPdfs(); });

  // Used by Undo, Redo, Graph, backup and restore. Storage keys stay math-worksheet-pdf: plus the file hash.
  window.pdfApi = {
    isOpen: () => document.body.classList.contains('pdf-open'),
    snapshot,
    save: saveBoxes,
    apply: applyBoxes,
    addGraph,
    // Placed points make the caption longer, which can push a low graph past the end of the page
    donePlotting: fig => {
      placeGraph(fig, Number(fig.dataset.x), Number(fig.dataset.y));
      clearCaptionOverlap(fig.parentNode);
      saveBoxes();
    },
    addAnswer,
    clear: clearPdf,
    openStored,
    close: closePdf,
    refreshSavedPdfs,
    currentHash: () => storeKey.startsWith(KEY + '-pdf:') ? storeKey.slice((KEY + '-pdf:').length) : '',
    reload: () => {
      if (!storeKey) return;
      let saved = [];
      // Same silent skip as opening: a bad save should not block the open PDF
      try { saved = JSON.parse(localStorage.getItem(storeKey)) || []; } catch (e) {}
      applyBoxes(saved);
    }
  };
})();
