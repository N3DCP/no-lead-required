// The site's name. Change it here: the browser tab follows.
const SITE_NAME = 'No Lead Required';
document.title = SITE_NAME;

// HOW THIS SCRIPT WORKS
// Each line of work is its own <math-field> element (from MathLive) inside #sheet.
// Everything is saved in the browser with localStorage; nothing is sent to a server.
// Order: helpers, graphing, colors, lines, then page setup and buttons.
const KEY = 'math-worksheet';
const sheet = document.getElementById('sheet');
let active = null;   // the line being typed on

// All math lines, top to bottom
// Graphs sit between lines inside #sheet, so only count the math fields
const lines = () => [...sheet.querySelectorAll(':scope > math-field')];
const lastLine = () => lines().at(-1);
const text = () => lines().map(f => f.value).join('\n');

// Saving waits until typing pauses, so Undo steps are not one per keystroke.
// flush() saves right away, before switching or clearing.
let saveTimer = null;
let commit = () => {};          // set up once the page is ready
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveTimer = null; commit(); }, 400);
}
// Save immediately if a save is still waiting
function flush() {
  if (saveTimer === null) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  commit();
}

// Put the cursor in a line, at its start or end
function go(field, atEnd = true) {
  if (!field) return;
  active = field;
  field.focus();
  field.position = atEnd ? field.lastOffset : 0;
}

// --- Colors ---
const COLORS = [['White', '#ffffff'], ['Cream', '#f7f4ef'], ['Yellow', '#fff7c2'],
  ['Green', '#dcfce7'], ['Blue', '#dbeafe'], ['Pink', '#fce7f3'],
  ['Dark green', '#0b140e'], ['Black', '#111111']];

// Change the background (page) or worksheet (paper) color and remember it
function setColor(which, hex) {        // which is 'page' or 'paper'
  const root = document.documentElement.style;
  root.setProperty('--' + which, hex);
  document.getElementById(which + 'Color').value = hex;
  if (which === 'page') {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    root.setProperty('--kb-text', r * 0.299 + g * 0.587 + b * 0.114 < 128 ? '#f5f5f5' : '#111111');
  }
  if (which === 'paper') {             // light writing on dark paper
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    root.setProperty('--ink', r * 0.299 + g * 0.587 + b * 0.114 < 128 ? '#f5f5f5' : '#1a1a1a');
  }
  try { localStorage.setItem(KEY + '-' + which, hex); } catch (e) {}
}

['page', 'paper'].forEach(which => {
  document.getElementById(which + 'Color')
    .addEventListener('input', e => setColor(which, e.target.value));
  try {
    const hex = localStorage.getItem(KEY + '-' + which);
    if (hex) setColor(which, hex);
  } catch (e) {}
});

const colorMenu = (id, label, which) => ({
  id, label,
  submenu: COLORS.map(([name, hex]) =>
    ({ id: id + '-' + name, label: name, onMenuSelect: () => setColor(which, hex) }))
});

// Turns typed text such as 2x^2 - 4 into a function of x (no eval)
// --- Graphing ---
function parse(src) {
  const t = src.toLowerCase().replace(/−/g, '-').replace(/²/g, '^2').replace(/^\s*(y|f\(x\))\s*=/, '')
    .match(/\d*\.?\d+|sqrt|sin|cos|tan|abs|ln|log|pi|\S/g) || [];
  let i = 0;
  const fns = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, abs: Math.abs, ln: Math.log, log: Math.log10 };
  const bad = () => { throw new Error('bad equation'); };
  // A small "recursive descent" parser. Order of operations comes from the
  // call chain: sum (+ -) calls product (* /), which calls signed (- ^), then atom.
  function sum() {
    let a = product();
    while (t[i] === '+' || t[i] === '-') {
      const op = t[i++], l = a, r = product();
      a = op === '+' ? x => l(x) + r(x) : x => l(x) - r(x);
    }
    return a;
  }
  // Multiplication and division, including implied ones like 2x
  function product() {
    let a = signed();
    while (i < t.length && t[i] !== '+' && t[i] !== '-' && t[i] !== ')') {
      const op = (t[i] === '*' || t[i] === '/') ? t[i++] : '*';   // 2x means 2*x
      const l = a, r = signed();
      a = op === '*' ? x => l(x) * r(x) : x => l(x) / r(x);
    }
    return a;
  }
  // Minus signs and powers
  function signed() {
    if (t[i] === '-') { i++; const v = signed(); return x => -v(x); }
    const base = atom();
    if (t[i] !== '^') return base;
    i++; const exp = signed();
    return x => Math.pow(base(x), exp(x));
  }
  // The smallest pieces: a number, x, pi, e, a function or (brackets)
  function atom() {
    const k = t[i++];
    if (k === 'x') return x => x;
    if (k === 'pi' || k === 'π') return () => Math.PI;
    if (k === 'e') return () => Math.E;
    if (fns[k]) { const v = atom(); return x => fns[k](v(x)); }
    if (k === '(') { const v = sum(); if (t[i++] !== ')') bad(); return v; }
    const n = Number(k);
    if (k === undefined || Number.isNaN(n)) bad();
    return () => n;
  }
  const f = sum();
  if (i < t.length) bad();
  return f;
}

// Find every (x, y) pair in the text
const parsePoints = s => [...s.replace(/−/g, '-').matchAll(/\(\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*\)/g)]
  .map(m => [Number(m[1]), Number(m[2])]);

// Splits "y <= 2x" or "x > 3" into variable, sign and right-hand side
// Separate an equation or inequality into its parts
function split(eq) {
  const t = eq.replace(/≤/g, '<=').replace(/≥/g, '>=');
  const m = t.match(/^\s*(x|y|f\(x\))\s*(<=|>=|<|>|=)(.*)$/i);
  return m ? { v: m[1].toLowerCase() === 'x' ? 'x' : 'y', op: m[2], rhs: m[3] } : { v: 'y', op: '=', rhs: t };
}

const parts = eq => eq.split(/[;\n]/).map(e => e.trim()).filter(Boolean);
let clipId = 0;

// Build one graph as an SVG string: grid, curves, shading, then points.
// R is the largest value shown on each axis; at() converts math units to pixels.
function drawGraph({ eq, pts, join, dotted }) {
  const P = parsePoints(pts);
  const R = Math.ceil(Math.max(10, ...P.flat().map(v => Math.abs(v) * 1.1)));
  const at = v => 200 + v * 190 / R;
  const step = R <= 12 ? 1 : Math.ceil(R / 10);
  const line = (x1, y1, x2, y2, o) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" opacity="${o}"/>`;
  let g = '';
  for (let v = -Math.floor(R / step) * step; v <= R; v += step) {
    g += line(at(v), 10, at(v), 390, 0.15) + line(10, at(-v), 390, at(-v), 0.15);
    if (v && v % (step * 2) === 0) g += `<text x="${at(v)}" y="212">${v}</text><text x="190" y="${at(-v) + 4}">${v}</text>`;
  }
  g += line(200, 10, 200, 390, 0.8) + line(10, 200, 390, 200, 0.8);
  const areas = [], colors = ['#2563eb', '#16a34a', '#9333ea', '#ea580c'];
  parts(eq).forEach((one, n) => {
    const { v, op, rhs } = split(one);
    const color = colors[n % colors.length];
    const f = parse(rhs);
    const above = op[0] === '>', shade = op !== '=';
    const dash = dotted || op === '<' || op === '>' ? ' stroke-dasharray="7 5"' : '';
    const stroke = d => `<path d="${d}" fill="none" stroke="${color}" stroke-width="2"${dash}/>`;
    const fill = d => { areas.push(d); return `<path d="${d}" fill="${color}" opacity="0.12"/>`; };
    if (v === 'x') {                       // vertical line such as x > 3
      const k = f(NaN);
      if (Math.abs(k) <= R) {
        if (shade) g += fill(`M${at(k)} 10H${above ? 390 : 10}V390H${at(k)}Z`);
        g += stroke(`M${at(k)} 10V390`);
      }
    } else {
      const clamp = y => Math.max(-R, Math.min(R, y));
      let d = '', area = '', prev = null;
      for (let i = 0; i <= 1520; i++) {
        const x = -R + i * R / 760, y = f(x);
        if (!Number.isFinite(y) || (prev !== null && Math.abs(y - prev) > R)) { prev = null; if (!Number.isFinite(y)) continue; }
        if (shade && prev !== null) {      // one thin strip at a time
          const x0 = at(x - R / 760), edge = above ? 10 : 390;
          area += `M${x0} ${at(-clamp(prev))}L${at(x)} ${at(-clamp(y))}V${edge}H${x0}Z`;
        }
        if (Math.abs(y) <= R) d += (prev !== null && Math.abs(prev) <= R ? 'L' : 'M') + at(x).toFixed(1) + ' ' + at(-y).toFixed(1);
        prev = y;
      }
      if (shade) g += fill(area);
      g += stroke(d);
    }
  });
  if (areas.length > 1) {          // solution of the system: inside every shaded area
    let overlap = '<rect x="10" y="10" width="380" height="380" fill="#f59e0b" opacity="0.55"/>';
    areas.forEach(d => {
      const id = 'clip' + (++clipId);
      overlap = `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${overlap}</g>`;
    });
    g += overlap;
  }
  if (join && P.length > 1) g += `<polyline points="${P.map(([x, y]) => at(x) + ',' + at(-y)).join(' ')}" fill="none" stroke="#dc2626" stroke-width="2"${dotted ? ' stroke-dasharray="7 5"' : ''}/>`;
  P.forEach(([x, y]) => g += `<circle cx="${at(x)}" cy="${at(-y)}" r="4" fill="#dc2626"/><text x="${at(x) + 6}" y="${at(-y) - 7}">(${x}, ${y})</text>`);
  return `<svg viewBox="0 0 400 400" font-size="10" fill="currentColor" text-anchor="middle">${g}</svg>`;
}

let graphs = [];             // each has "after": how many lines come before it
// Record where each graph on the page currently sits
function readGraphs() {
  let count = 0;
  graphs = [];
  [...sheet.children].forEach(el => {
    if (el.tagName === 'MATH-FIELD') count++;
    else if (el.graph) graphs.push({ ...el.graph, after: count });
  });
  return graphs;
}
// Redraw all graphs from the list and save them
function showGraphs() {
  sheet.querySelectorAll(':scope > figure').forEach(f => f.remove());
  const all = lines();
  graphs.forEach((g, i) => {
    const fig = document.createElement('figure');
    fig.innerHTML = drawGraph(g) + '<figcaption></figcaption><button type="button">Remove graph</button>';
    fig.querySelector('figcaption').textContent = describe(g);
    const svg = fig.querySelector('svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', describe(g));
    fig.querySelector('button').setAttribute('aria-label', 'Remove ' + describe(g));
    fig.querySelector('button').onclick = () => { readGraphs(); graphs.splice(i, 1); showGraphs(); };
    fig.graph = g;
    sheet.insertBefore(fig, all[g.after ?? all.length] || null);
  });
  // always leave a line to carry on with below a graph
  if (sheet.lastElementChild?.tagName === 'FIGURE') addLine(sheet.lastElementChild);
  try { localStorage.setItem(KEY + '-graphs', JSON.stringify(graphs)); } catch (e) {}
  save();
}

// Graph dialog
const graphBox = document.getElementById('graphBox');
document.getElementById('graphBtn').addEventListener('click', () => graphBox.showModal());
// Check the typed equation, then add the graph under the current line
document.getElementById('plotBtn').addEventListener('click', () => {
  const g = { eq: document.getElementById('eqIn').value, pts: document.getElementById('ptsIn').value,
              join: document.getElementById('joinIn').checked,
              dotted: document.getElementById('dotIn').checked };
  if (!g.eq.trim() && !parsePoints(g.pts).length) { alert('Type an equation, or points like (1,2) (2,2)'); return; }
  try { parts(g.eq).forEach(one => parse(split(one).rhs)); }
  catch (e) { alert('Could not read that equation. Try something like y = 2x + 1'); return; }
  // put the graph under the current line and carry on below it
  readGraphs();
  const at = lines().indexOf(active);
  g.after = at < 0 ? lines().length : at + 1;
  graphs.push(g);
  graphs.sort((a, b) => a.after - b.after);
  announce(describe(g) + ' added');
  showGraphs();
  graphBox.close();
  setTimeout(() => go(lines()[g.after]), 0);
});

// Speak a message to screen reader users
function announce(message) {
  const box = document.getElementById('say');
  box.textContent = '';
  setTimeout(() => box.textContent = message, 50);
}

// Text version of a graph, for its caption and screen readers
function describe({ eq, pts, join, dotted }) {
  const list = parts(eq).map(one => {
    const { v, op } = split(one);
    const side = v === 'x' ? (op[0] === '>' ? 'right' : 'left') : (op[0] === '>' ? 'above' : 'below');
    return one + (dotted || op === '<' || op === '>' ? ', dotted line' : '') + (op === '=' ? '' : ', shaded ' + side);
  });
  const P = parsePoints(pts).map(([x, y]) => '(' + x + ', ' + y + ')');
  return 'Graph' + (list.length ? ' of ' + list.join('; and ') : '') +
    (P.length ? ' with points ' + P.join(', ') + (join && P.length > 1 ? ', connected in order' : '') : '');
}

// --- Lines ---
// Create a math line below "after", optionally filled with saved math
function addLine(after, value = '') {
  const f = document.createElement('math-field');
  sheet.insertBefore(f, after ? after.nextSibling : null);
  f.mathVirtualKeyboardPolicy = matchMedia('(pointer: coarse)').matches ? 'auto' : 'manual';  // touch: open on tap
  f.mathModeSpace = '\\:';          // space bar leaves a gap
  f.value = value;
  f.addEventListener('focusin', () => f.setAttribute('aria-label', 'Math line ' + (lines().indexOf(f) + 1) + ' of ' + lines().length));
  // The menu's own Background option only highlights math, so swap it out
  f.menuItems = [
    ...f.menuItems.filter(item => item.id !== 'background-color'),
    colorMenu('page-color', 'Background color', 'page'),
    colorMenu('sheet-color', 'Worksheet color', 'paper')
  ];

  f.addEventListener('focusin', () => {
    active = f;
    lines().forEach(l => l.classList.toggle('current', l === f));
  });
  f.addEventListener('input', save);

  // Enter adds a line; Backspace removes an empty one
  f.addEventListener('keydown', e => {
    if (e.key === 'Enter' && f.mode !== 'latex') {
      e.preventDefault();
      e.stopPropagation();
      newLine();
    } else if (e.key === 'Backspace' && f.value === '' && lines().length > 1) {
      e.preventDefault();
      const i = lines().indexOf(f);
      const prev = lines()[i - 1];
      const next = lines()[i + 1];
      f.remove();
      announce('Line removed');
      go(prev || next);
      save();
    }
  }, { capture: true });

  // Arrow keys move between lines
  f.addEventListener('move-out', e => {
    const d = e.detail.direction;
    const up = d === 'upward' || d === 'backward';
    const target = lines()[lines().indexOf(f) + (up ? -1 : 1)];
    if (target) { e.preventDefault(); go(target, up); }
  });
  return f;
}

// Add a line under the current one and move to it
function newLine() {
  go(addLine(active && active.parentNode === sheet ? active : lastLine()));
  announce('New line ' + (lines().indexOf(active) + 1));
  save();
  active.scrollIntoView({ block: 'nearest' });
}

// --- Page setup: runs once MathLive has loaded ---
customElements.whenDefined('math-field').then(() => {
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
  (saved.length ? saved : ['']).forEach(v => addLine(sheet.lastElementChild, v));
  try { graphs = JSON.parse(localStorage.getItem(KEY + '-graphs')) || []; showGraphs(); } catch (e) {}
  go(lastLine());

  // Click the blank paper to keep working underneath
  sheet.addEventListener('click', e => {
    if (e.target !== sheet) return;
    const last = lastLine();
    if (last.value === '') go(last);
    else { active = last; newLine(); }
  });

  // Stop toolbar buttons from stealing the cursor
  document.querySelector('.toolbar').addEventListener('pointerdown', e => {
    if (!e.target.closest('.swatch')) e.preventDefault();
  });

  // One keyboard: our math tabs, then MathLive's numbers, letters and Greek
  const P = '\\placeholder{}';
  // Tall symbols get a smaller label so they fit inside the key
  const key = (latex, insert, tooltip) => ({
    latex: /frac|int|sum|Big/.test(latex) ? '\\scriptstyle ' + latex : latex,
    insert: insert || latex, tooltip });
  // Keyboard key for stacked arithmetic with a bar and answer space
  const column = (op, tooltip) => ({ label: 'Column ' + (op === '\\times' ? '×' : op === '-' ? '−' : '+'), width: 2, tooltip,
    insert: '\\begin{array}{r}' + P + '\\\\ \\underline{' + op + '\\quad' + P + '}\\\\ ' + P + '\\end{array}' });
  // To add a symbol: add key(what to show, what to insert, description) to a row.
  // #0 and #? mark where the cursor or blank boxes go.
  const kb = window.mathVirtualKeyboard;
  kb.layouts = [
    { label: 'Algebra', rows: [
      [key('\\frac{a}{b}', '\\frac{#@}{#?}', 'fraction'), key('\\sqrt{x}', '\\sqrt{#0}', 'square root'),
       key('\\sqrt[n]{x}', '\\sqrt[' + P + ']{#0}', 'nth root'), key('x^n', '#@^{#?}', 'power'),
       key('(x)', '\\left(#0\\right)', 'parentheses'), key('|x|', '\\left|#0\\right|', 'absolute value')],
      [key('x'), key('y'), key('='), key('\\neq'), key('\\le'), key('\\ge'), key('\\pm'), key('\\implies')],
      [key('\\log_b', '\\log_{#?}\\left(#?\\right)', 'log with a base'), key('\\ln'), key('e'), key('\\pi'),
       { label: 'System', width: 2, tooltip: 'system of equations', insert: '\\begin{cases}' + P + '\\\\ ' + P + '\\end{cases}' }],
      [column('+', 'column addition'), column('-', 'column subtraction'), column('\\times', 'column multiplication'),
       // quotient on top, divisor ) dividend under a bar, then two subtract-and-bring-down steps
       { label: 'Long ÷', width: 2, tooltip: 'long division',
         insert: '\\begin{array}{r}' + P + '\\\\ ' + P + '\\overline{)' + P + '}'
           + ('\\\\ \\underline{-' + P + '}\\\\ ' + P).repeat(2) + '\\end{array}' },
       { label: 'Add row', width: 2, tooltip: 'add a row below', command: 'addRowAfter' }]
    ] },
    { label: 'Calculus', rows: [
      [key('\\int', '\\int #0 \\, dx', 'integral'), key('\\int_a^b', '\\int_{#?}^{#?} #? \\, dx', 'definite integral'),
       key('\\sum', '\\sum_{#?}^{#?} #?', 'sum'), key('\\lim', '\\lim_{#? \\to #?} #?', 'limit')],
      [key('\\frac{d}{dx}', '\\frac{d}{dx} #0', 'derivative'), key('\\frac{\\partial}{\\partial x}', null, 'partial derivative'),
       key('\\Big|_a^b', '\\left.#?\\right|_{#?}^{#?}', 'evaluate from a to b'), key('\\infty'), key('\\theta')],
      [key('\\sin'), key('\\cos'), key('\\tan'), key('\\ln'), { label: '[backspace]', width: 2 }]
    ] },
    'numeric', 'alphabetic', 'greek'
  ];

  // Keep the action bar sitting just above the keyboard
  kb.addEventListener('geometrychange', () => {
    const h = kb.boundingRect.height;
    const bar = document.querySelector('.toolbar');
    // With the keyboard open the bar shrinks to a few buttons, to show more page
    document.body.classList.toggle('kb-open', h > 0);
    document.getElementById('keyboardBtn').textContent = h > 0 ? 'Close keyboard' : 'Math keyboard';
    bar.style.bottom = h + 'px';
    document.body.style.paddingBottom = h > 0 ? (h + bar.offsetHeight + 16) + 'px' : '';
    if (h > 0 && active) active.scrollIntoView({ block: 'nearest' });
  });

  // Text switches the current line between words and math
  // --- Bottom bar buttons ---
  document.getElementById('textBtn').addEventListener('click', () => {
    active.focus();
    active.executeCommand(['switchMode', active.mode === 'text' ? 'math' : 'text']);
  });

  ['nameIn', 'classIn'].forEach(id => {
    const box = document.getElementById(id);
    try { box.value = localStorage.getItem(KEY + '-' + id) || ''; } catch (e) {}
    box.addEventListener('input', () => {
      try { localStorage.setItem(KEY + '-' + id, box.value); } catch (e) {}
    });
  });

  document.getElementById('newLineBtn').addEventListener('click', newLine);

  // Show or hide the math keyboard
  document.getElementById('keyboardBtn').addEventListener('click', () => {
    const kb = window.mathVirtualKeyboard;
    active.focus();
    kb.visible ? kb.hide() : kb.show();
  });

  // Copy every line as LaTeX text
  document.getElementById('copyBtn').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text()); alert('Copied'); }
    catch (e) { alert('Could not copy'); }
  });

  // Empty this worksheet (Undo can bring it back)
  document.getElementById('clearBtn').addEventListener('click', () => {
    if (!confirm('Clear the whole page? Undo can bring it back.')) return;
    flush();
    sheet.replaceChildren();
    graphs = [];
    showGraphs();
    active = null;
    go(addLine(null));
    save();
  });

  // Email: save a PDF, then open a draft (web pages cannot attach files)
  const box = document.getElementById('emailBox');
  const to = document.getElementById('emailTo');
  const subject = document.getElementById('emailSubject');
  document.getElementById('emailBtn').addEventListener('click', () => {
    try { to.value = to.value || localStorage.getItem(KEY + '-prof') || ''; } catch (e) {}
    // the subject follows the document title (the PDF's name when one is open)
    subject.value = document.title.replace(' - ' + SITE_NAME, '') + ', ' + new Date().toLocaleDateString();
    box.showModal();
  });
  document.getElementById('pdfStep').addEventListener('click', printPage);
  const mailWith = document.getElementById('mailWith');
  try { mailWith.value = localStorage.getItem(KEY + '-mail') || 'app'; } catch (e) {}
  const note = 'Hello,\n\nMy math work is attached as a PDF.\n\nThank you';
  // Keep the address and email choice for next time
  const remember = () => {
    try {
      localStorage.setItem(KEY + '-prof', to.value);
      localStorage.setItem(KEY + '-mail', mailWith.value);
    } catch (e) {}
  };

  // Opens a draft in the user's own email. No server is involved.
  document.getElementById('mailStep').addEventListener('click', () => {
    if (!to.value || !to.checkValidity()) { alert("Enter your professor's email address"); return; }
    remember();
    const [who, su, body] = [to.value, subject.value, note].map(encodeURIComponent);
    const links = {
      gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${who}&su=${su}&body=${body}`,
      school: `https://outlook.office.com/mail/deeplink/compose?to=${who}&subject=${su}&body=${body}`,
      outlook: `https://outlook.live.com/mail/0/deeplink/compose?to=${who}&subject=${su}&body=${body}`
    };
    if (links[mailWith.value]) window.open(links[mailWith.value], '_blank', 'noopener');
    else location.href = `mailto:${who.replace('%40', '@')}?subject=${su}&body=${body}`;
  });

  // Phones and some computers can hand a file straight to an email app
  const probe = new File([''], 'a.pdf', { type: 'application/pdf' });
  document.getElementById('shareRow').hidden = !navigator.canShare?.({ files: [probe] });
  document.getElementById('shareStep').addEventListener('click', async () => {
    const file = document.getElementById('shareFile').files[0];
    if (!file) { alert('Choose your saved PDF first'); return; }
    remember();
    if (to.value) navigator.clipboard?.writeText(to.value).catch(() => {});
    try { await navigator.share({ files: [file], title: subject.value, text: note }); }
    catch (e) { if (e.name !== 'AbortError') alert('Sharing did not work. Use the draft button instead.'); }
  });

      // Saved worksheets, undo and redo
      const STORE = KEY + '-sheets';
      // Everything on the current worksheet, as plain data
      const snapshot = () => ({ lines: lines().map(f => f.value), graphs: readGraphs().slice() });
      const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let db = null;
      try { db = JSON.parse(localStorage.getItem(STORE)); }
  catch (e) {
    try { localStorage.setItem(STORE + '-damaged', localStorage.getItem(STORE)); } catch (err) {}
    alert('Your saved worksheets could not be read. A copy was kept in this browser.');
  }
      let past = [], future = [], now, warned = false;

      // Write all worksheets to browser storage
      function persist() {
    // Show the worksheet's name in the browser tab and at the top of the page
    document.title = (db.list[db.current].title.trim() || 'Untitled') + ' - ' + SITE_NAME;
    const heading = document.getElementById('docTitle');
    if (document.activeElement !== heading) heading.value = db.list[db.current].title;
        try { localStorage.setItem(STORE, JSON.stringify(db)); }
        catch (e) {
          if (!warned) alert('This browser could not save your work. Save a PDF before closing.');
          warned = true;
        }
      }

      // Rebuild the page from saved data
      function apply(state) {
        sheet.replaceChildren();
        active = null;
        (state.lines.length ? state.lines : ['']).forEach(v => addLine(sheet.lastElementChild, v));
        graphs = state.graphs.slice();
        showGraphs();
        go(lastLine());
        clearTimeout(saveTimer);       // loading is not an edit
        saveTimer = null;
      }

      // Copy what is on the page into the current worksheet
      function keep() {
        Object.assign(db.list[db.current], snapshot());
        persist();
      }

      commit = () => {
        const next = JSON.stringify(snapshot());
        if (next === now) return;
        past.push(now);
        if (past.length > 100) past.shift();
        future = [];
        now = next;
        keep();
      };

      // Switch worksheets; Undo history starts fresh
      function open(id) {
        db.current = id;
        apply(db.list[id]);
        past = []; future = [];
        now = JSON.stringify(snapshot());
        persist();
      }

      // Undo and Redo: move one snapshot between the two stacks
      function step(from, to, word) {
        flush();
        if (!from.length) { announce('Nothing to ' + word); return; }
        to.push(now);
        now = from.pop();
        apply(JSON.parse(now));
        keep();
        announce(word + ' done');
      }
      document.getElementById('undoBtn').addEventListener('click', () => step(past, future, 'undo'));
      document.getElementById('redoBtn').addEventListener('click', () => step(future, past, 'redo'));
      window.addEventListener('pagehide', flush);

      if (db && db.list && db.list[db.current]) open(db.current);
      else {                                 // first run: keep the work already on the page
        const id = newId();
        db = { current: id, list: { [id]: { title: 'Worksheet 1', ...snapshot() } } };
        now = JSON.stringify(snapshot());
        persist();
      }

      document.getElementById('docTitle').addEventListener('input', e => {
        db.list[db.current].title = e.target.value;
        persist();
      });

      const pick = document.getElementById('sheetPick');
      const title = document.getElementById('sheetName');
      // Fill the dropdown in the Worksheets window
      function listSheets() {
        pick.replaceChildren(...Object.entries(db.list).map(([id, d]) => new Option(d.title, id)));
        pick.value = db.current;
        title.value = db.list[db.current].title;
      }
      // Store a new worksheet and return its id
      function addSheet(name, state) {
        const id = newId();
        db.list[id] = { title: name, lines: state.lines, graphs: state.graphs };
        return id;
      }
      document.getElementById('sheetsBtn').addEventListener('click', () => {
        flush(); listSheets(); document.getElementById('sheetBox').showModal();
      });
      pick.addEventListener('change', () => { flush(); open(pick.value); listSheets(); });
      title.addEventListener('input', () => {
        db.list[db.current].title = title.value;
        pick.selectedOptions[0].textContent = title.value;
        persist();
      });
      document.getElementById('newSheet').addEventListener('click', () => {
        flush();
        open(addSheet('Worksheet ' + (Object.keys(db.list).length + 1), { lines: [''], graphs: [] }));
        listSheets();
      });
      // Delete after confirming; there is always at least one worksheet
      document.getElementById('deleteSheet').addEventListener('click', () => {
        if (!confirm('Delete "' + db.list[db.current].title + '"? This cannot be undone.')) return;
        flush();
        delete db.list[db.current];
        open(Object.keys(db.list)[0] || addSheet('Worksheet 1', { lines: [''], graphs: [] }));
        listSheets();
      });
      // Download every worksheet as one .nlr file (JSON inside)
      document.getElementById('backupBtn').addEventListener('click', () => {
        flush();
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/octet-stream' }));
        link.download = 'worksheets-backup.nlr';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      });
      // Restoring adds copies, so nothing already saved is overwritten
      document.getElementById('restoreIn').addEventListener('change', async e => {
        try {
          const found = Object.values(JSON.parse(await e.target.files[0].text()).list)
            .filter(d => d && Array.isArray(d.lines) && Array.isArray(d.graphs))
        .map(d => ({ title: String(d.title ?? 'Worksheet'),
          lines: d.lines.filter(v => typeof v === 'string'),
          graphs: d.graphs.filter(g => { try { drawGraph(g); return true; } catch (err) { return false; } }) }));
          if (!found.length) throw new Error('empty');
          found.forEach(d => addSheet(d.title + ' (restored)', d));
          persist();
          listSheets();
          alert('Restored ' + found.length + ' worksheet(s). Pick one from the list.');
        } catch (err) { alert('That file is not a worksheet backup'); }
        e.target.value = '';
      });

  document.getElementById('printBtn').addEventListener('click', printPage);
});

// --- Extras ---
// Easter egg: up up down down left right left right B A, then "start"
const arrows = 'UUDDLRLR';
let typed = '';
window.addEventListener('keydown', e => {
  const k = e.key.startsWith('Arrow') ? e.key[5] : e.key.length === 1 ? e.key.toLowerCase() : '';
  if (!k) return;
  typed = (typed + k).slice(-20);
  if (typed.endsWith(arrows + 'bastart')) { typed = ''; chime(); }
}, true);

// Play six quick square-wave notes
function chime() {
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  [523, 659, 784, 1047, 784, 1047].forEach((hz, i) => {
    const osc = ac.createOscillator(), vol = ac.createGain(), t = ac.currentTime + i * 0.1;
    osc.type = 'square';
    osc.frequency.value = hz;
    vol.gain.setValueAtTime(0.08, t);
    vol.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(vol).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  });
  setTimeout(() => ac.close(), 1200);
}

// Today's date, rechecked so a tab left open overnight stays correct
function showDate() {
  document.getElementById('dateLabel').textContent = new Date().toLocaleDateString(undefined,
    { year: 'numeric', month: 'short', day: 'numeric' });
}
showDate();
setInterval(showDate, 60000);
window.addEventListener('beforeprint', showDate);

// --- Theme presets ---
// To add one, copy a row. Colors in order: background, paper, toolbar,
// buttons, button edge, bright highlight, accent (main button and cursor).
const THEMES = {
  'Green & black': ['#0b140e', '#ffffff', '#050805', '#0b140e', '#166534', '#22c55e', '#15803d'],
  'Ocean':         ['#0c1a2e', '#ffffff', '#08111f', '#13263f', '#1e4976', '#38bdf8', '#0369a1'],
  'Purple':        ['#1a1028', '#ffffff', '#110a1c', '#271a3d', '#5b3a8c', '#c084fc', '#7e22ce'],
  'Rose':          ['#2a0f1a', '#fffafb', '#1c0a11', '#3d1726', '#9f2d55', '#fb7185', '#be123c'],
  'Light':         ['#e5e7eb', '#ffffff', '#1f2937', '#374151', '#6b7280', '#93c5fd', '#1d4ed8'],
  'High contrast': ['#000000', '#ffffff', '#000000', '#000000', '#ffffff', '#ffff00', '#0000cc']
};

const themePick = document.getElementById('themePick');
themePick.append(...Object.keys(THEMES).map(name => new Option(name)));

// Apply the bar, button and accent colors of a theme
function useTheme(name) {
  const [, , bar, btn, edge, bright, accent] = THEMES[name];
  Object.entries({ 'toolbar-bg': bar, btn, edge, bright, accent })
    .forEach(([key, value]) => document.documentElement.style.setProperty('--' + key, value));
  themePick.value = name;
  document.body.classList.toggle('high-contrast', name === 'High contrast');
}

themePick.addEventListener('change', () => {
  const name = themePick.value;
  useTheme(name);
  setColor('page', THEMES[name][0]);
  setColor('paper', THEMES[name][1]);
  try { localStorage.setItem(KEY + '-theme', name); } catch (e) {}
});

try {
  const saved = localStorage.getItem(KEY + '-theme');
  if (THEMES[saved]) useTheme(saved);    // page and paper colors are restored separately
} catch (e) {}

// --- Favicon ---
// Matches the theme. Once the background or paper color is customized it shows a rainbow.
function updateFavicon() {
  const [page, paper, bar, , , bright] = THEMES[themePick.value];
  const custom = document.getElementById('pageColor').value !== page
    || document.getElementById('paperColor').value !== paper;
  const root = "M10 36h7l7 15 11-35h19M38 29l13 17M51 29L38 46";
  const line = (d, color, width) =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  // curved bands, red on the outside to violet on the inside
  const rainbow = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#4f46e5', '#8b5cf6']
    .map((color, i) => { const r = 29 - i * 3; return line(`M${32 - r} 47A${r} ${r} 0 0 1 ${32 + r} 47`, color, 3.2); })
    .join('');
  const art = custom
    ? '<rect width="64" height="64" rx="14" fill="#0f172a"/>' + rainbow + line(root, '#000', 8) + line(root, '#fff', 4)
    : `<rect x="2" y="2" width="60" height="60" rx="12" fill="${bar}" stroke="${bright}" stroke-width="3"/>` + line(root, bright, 5);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${art}</svg>`;
  document.querySelector('link[rel="icon"]').href = 'data:image/svg+xml,' + encodeURIComponent(svg);
}
// themes and color pickers both change the page's style, so watch that
new MutationObserver(updateFavicon).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
updateFavicon();

// Keep a copy of the site for offline use (see sw.js)
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline mode unavailable', e));
}

// Printing: leave the line being typed, so no cursor or highlight ends up in the PDF
window.addEventListener('beforeprint', () => {
  if (document.activeElement?.tagName === 'MATH-FIELD') document.activeElement.blur();
  window.mathVirtualKeyboard?.hide();
});

// Used by the Print and Save as PDF buttons. The short wait lets the cursor disappear.
function printPage() {
  document.activeElement?.blur();
  window.mathVirtualKeyboard?.hide();
  setTimeout(() => window.print(), 100);
}
