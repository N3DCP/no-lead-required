// The site's name. Change it here: the browser tab follows.
const SITE_NAME = 'No Lead Required';
// Search engines read the title in the HTML. The tab switches to the worksheet
// name after the page is used, so a fresh crawl does not pick up Worksheet 1.
const SEARCH_TITLE = document.title;
let sheetTabTitle = SEARCH_TITLE;
let tabFollowsSheet = false;

function showSheetTabTitle() {
  document.title = tabFollowsSheet ? sheetTabTitle : SEARCH_TITLE;
}

function setSheetTabTitle(name) {
  const clean = String(name || '').trim() || 'Untitled';
  sheetTabTitle = clean + ' - ' + SITE_NAME;
  showSheetTabTitle();
}

function followSheetInTab() {
  if (tabFollowsSheet) return;
  tabFollowsSheet = true;
  showSheetTabTitle();
}

// The page focuses a math line on its own, and an automated render can report
// window focus, so the tab waits until the person actually uses the page.
['pointerdown', 'keydown', 'touchstart', 'mousemove'].forEach(type => {
  window.addEventListener(type, followSheetInTab, { once: true, passive: true });
});

// HOW THIS SCRIPT WORKS
// Each line of work is its own <math-field> element (from MathLive) inside #sheet.
// Graphs are drawn as figures between those lines, or on a PDF page while that
// worksheet is open. Worksheet text is saved in localStorage. PDF files are
// larger, so they are saved in IndexedDB. PDF answers and graphs are saved together.
// Nothing is sent to a server.
// Order: helpers, colors, graphing, lines, then page setup, the math keyboard,
// saved worksheets, PDF undo, and backup salvage. Bottom-bar buttons sit with
// that page setup.
const KEY = 'math-worksheet';
const sheet = document.getElementById('sheet');
let active = null;   // the line being typed on

// All math lines, top to bottom
// Graphs sit between lines inside #sheet, so only count the math fields
const lines = () => [...sheet.querySelectorAll(':scope > math-field')];
const lastLine = () => lines().at(-1);
const text = () => lines().map(f => f.value).join('\n');

// Undo waits until typing pauses, so one pause is one Undo step.
// The worksheet itself is written as soon as it changes. A hidden or closed
// page can freeze or skip the pause timer, and waiting those 400ms used to
// drop the last work if someone left in that window.
// restoring is true while a saved worksheet is being put back on the page,
// because that is not a new edit.
let saveTimer = null;
let restoring = false;
let commit = () => {};          // set up once the page is ready
let persistNow = () => {};      // set up once saved worksheets are ready
function save() {
  if (restoring) return;
  persistNow();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveTimer = null; commit(); }, 400);
}
// Write the current work, and finish a waiting Undo step, before switching, clearing, or leaving
function flush() {
  persistNow();
  if (saveTimer !== null) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  commit();
}
// Hidden tabs are often frozen or discarded before the pause timer runs.
// pagehide and beforeunload cover leaving, including a reload or close.
function saveIfLeaving() {
  flush();
}

// Put the cursor in a line, at its start or end
function go(field, atEnd = true) {
  if (!field) return;
  active = field;
  nameMathField(field);
  field.focus();
  field.position = atEnd ? field.lastOffset : 0;
  // MathLive moves typing into an inner text box; name that box as well
  nameMathField(field);
}

// Name a math line or PDF answer box for screen readers, including MathLive's inner text box
function nameMathField(field) {
  if (!field || field.tagName !== 'MATH-FIELD') return;
  let label = field.getAttribute('aria-label') || '';
  if (field.parentNode === sheet) {
    const all = lines();
    const n = all.indexOf(field) + 1;
    label = 'Math line ' + n + ' of ' + all.length + (field.mode === 'text' ? ', text' : '');
    // Include the spoken math so a blank fraction is not read as LaTeX source
    const spoken = spokenMath(field);
    if (spoken) label += ', ' + spoken;
  } else if (field.closest?.('#pdfPages')) {
    // Keep the page and move hint, and add the same text/math and spoken math as a typed line
    const page = field.parentNode?.dataset?.page || '';
    label = 'Answer on page ' + page + '. Alt plus arrow keys moves it.';
    if (field.mode === 'text') label += ', text';
    const spoken = spokenMath(field);
    if (spoken) label += ', ' + spoken;
  }
  if (!label) return;
  field.setAttribute('aria-label', label);
  const sink = field.shadowRoot?.querySelector('[part="keyboard-sink"]');
  if (sink) sink.setAttribute('aria-label', label);
  tidyMathChrome(field);
}

// A screen reader reads the whole name again each time it changes, so the name is not
// updated while typing. It catches up on the next cursor key, or on leaving the box.
const nameTypedMath = e => nameMathField(e.target?.closest?.('math-field'));
document.addEventListener('focusout', nameTypedMath, true);
document.addEventListener('keyup', e => {
  if (/^(Arrow|Home|End|Tab)/.test(e.key)) nameTypedMath(e);
}, true);

// Refresh every worksheet line name after a line is added or removed
function refreshLineLabels() {
  lines().forEach(nameMathField);
}

// MathLive's menu and keyboard buttons otherwise repeat their names
function tidyMathChrome(field) {
  const root = field.shadowRoot;
  if (!root) return;
  root.querySelectorAll('[part="menu-toggle"], [part="virtual-keyboard-toggle"]').forEach(btn => {
    const raw = btn.getAttribute('data-tooltip') || btn.querySelector('svg')?.getAttribute('aria-label') || 'Menu';
    const name = /keyboard/i.test(raw) ? 'Math keyboard' : 'Menu';
    btn.setAttribute('aria-label', name);
    btn.querySelectorAll('svg').forEach(svg => {
      svg.setAttribute('aria-hidden', 'true');
      svg.removeAttribute('aria-label');
    });
  });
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
// Worksheet lines store fractions as LaTeX. Turn that, and typed forms such as
// y = (1/2)x, into the plain language the parser already reads.
function plainMath(src) {
  let s = String(src || '');
  s = s.replace(/\\left|\\right/g, '');
  s = s.replace(/\\[,!;:]/g, ' ');
  s = s.replace(/\\cdot|\\times/g, '*').replace(/\\div/g, '/');
  s = s.replace(/\\leq|\\le\b/g, '<=').replace(/\\geq|\\ge\b/g, '>=');
  s = s.replace(/\\pi\b/g, 'pi').replace(/\\theta\b/g, 'theta').replace(/\\infty\b/g, 'Infinity');
  s = s.replace(/\\ /g, ' ');
  s = s.replace(/\\placeholder\{[^{}]*\}/g, '');
  for (let n = 0; n < 8; n++) {
    const next = s
      .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '(($1)/($2))')
      .replace(/\\frac\s*([0-9A-Za-z])\s*([0-9A-Za-z])/g, '(($1)/($2))')
      .replace(/\\sqrt\[([^\[\]]*)\]\{([^{}]*)\}/g, '(($2)^(1/($1)))')
      .replace(/\\sqrt\{([^{}]*)\}/g, 'sqrt($1)')
      .replace(/\^\{([^{}]*)\}/g, '^($1)')
      .replace(/_\{[^{}]*\}/g, '');
    if (next === s) break;
    s = next;
  }
  s = s.replace(/\\mathrm\{([^{}]*)\}/g, '$1').replace(/\\operatorname\{([^{}]*)\}/g, '$1');
  s = s.replace(/[{}]/g, '');
  s = s.replace(/\\([a-zA-Z]+)/g, '$1');
  return s.replace(/\s+/g, ' ').trim();
}

function parse(src) {
  const t = plainMath(src).toLowerCase().replace(/−/g, '-').replace(/²/g, '^2').replace(/^\s*(y|f\(x\))\s*=/, '')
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
  const t = plainMath(eq).replace(/≤/g, '<=').replace(/≥/g, '>=');
  // "2x + 1 = y" and "3 < x" have the variable last. Turn them around, and the sign with them.
  // An x on both sides, such as 2x + 1 = x, is not a line to draw, so it is left as it is.
  const last = t.match(/^(.+?)(<=|>=|<|>|=)\s*(x|y|f\(x\))\s*$/i);
  if (last && (last[3].toLowerCase() !== 'x' || !/[xy]/i.test(last[1]))) {
    const turned = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '=': '=' };
    return { v: last[3].toLowerCase() === 'x' ? 'x' : 'y', op: turned[last[2]], rhs: last[1] };
  }
  const m = t.match(/^\s*(x|y|f\(x\))\s*(<=|>=|<|>|=)(.*)$/i);
  return m ? { v: m[1].toLowerCase() === 'x' ? 'x' : 'y', op: m[2], rhs: m[3] } : { v: 'y', op: '=', rhs: t };
}

const parts = eq => eq.split(/[;\n]/).map(e => e.trim()).filter(Boolean);
let clipId = 0;

// What connected points make: a 'vertical' or 'straight' line, a 'path' that only goes one way
// across, a 'doubled' path that turns back over itself, or just a 'dot'
function pathShape(P) {
  if (!P.some(([x, y]) => x !== P[0][0] || y !== P[0][1])) return 'dot';
  const xs = P.map(([x]) => x);
  const [ax, ay] = P[xs.indexOf(Math.min(...xs))], [bx, by] = P[xs.indexOf(Math.max(...xs))];
  if (ax === bx) return 'vertical';
  const slack = 1e-9 * (bx - ax + Math.abs(by - ay)) * Math.max(...P.flat().map(Math.abs));   // decimals do not add up exactly
  if (P.every(([x, y]) => Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) <= slack)) return 'straight';
  const oneWay = way => xs.every((x, i) => !i || (x - xs[i - 1]) * way >= 0);
  return oneWay(1) || oneWay(-1) ? 'path' : 'doubled';
}
// The side of the connected points that is shaded, or '' for none. A graph with an equation
// gets its shading from the sign in the equation instead. As with x > 3, above means right.
function pointSide({ eq, pts, join, shade }) {
  if (!join || (shade !== 'above' && shade !== 'below') || parts(eq).length) return '';
  const shape = pathShape(parsePoints(pts));
  if (shape === 'vertical') return shade === 'above' ? 'right' : 'left';
  return shape === 'straight' || shape === 'path' ? shade : '';
}

// Choose a place for each point's label that misses the axis numbers, the line, the other points,
// and the labels already placed. Everything here is in pixels. Returns the middle of each label's baseline.
function labelSpots(dots, line, numbers) {
  const box = (x, y, t) => [x - t.length * 2.7, y - 9, x + t.length * 2.7, y + 2];
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const taken = numbers.map(n => box(...n));
  const along = line.flatMap(([x, y], i) => {
    if (!i) return [];
    const [px, py] = line[i - 1], n = Math.min(2000, Math.ceil(Math.hypot(x - px, y - py) / 4));
    return Array.from({ length: n }, (_, k) => [px + (x - px) * k / n, py + (y - py) * k / n]);
  });
  return dots.map(([x, y, t]) => {
    const w = t.length * 2.7 + 8;
    const spots = [[w, -7], [-w, -7], [w, 15], [-w, 15], [0, -12], [0, 20], [w, -17], [-w, -17], [w, 25], [-w, 25]]
      .map(([dx, dy], order) => {
        const b = box(x + dx, y + dy, t);
        const inside = ([px, py], r) => hit(b, [px - r, py - r, px + r, py + r]);
        const cost = order / 10 + 20 * (b[0] < 0 || b[1] < 0 || b[2] > 400 || b[3] > 400)
          + 8 * taken.filter(o => hit(b, o)).length + 6 * dots.filter(d => inside(d, 4)).length
          + along.filter(p => inside(p, 1)).length;
        return { cost, b, at: [x + dx, y + dy] };
      });
    const best = spots.reduce((a, c) => c.cost < a.cost ? c : a);
    taken.push(best.b);
    return best.at;
  });
}

// Build one graph as an SVG string: grid, curves, shading, then points.
// R is the largest value shown on each axis; at() converts math units to pixels.
function drawGraph(spec) {
  const { eq, pts, join, dotted, shade: pointShade, view } = spec;
  // Geometry uses the same grid, then draws named points and school figures on it
  const geoOn = typeof isGeo === 'function' && isGeo(spec);
  const P = geoOn ? geoPoints(spec) : parsePoints(pts);
  const R = Math.ceil(Math.max(10, ...P.flat().map(v => Math.abs(v) * 1.1)));
  const [x0, x1, y0, y1] = view || [-R, R, -R, R];          // the part of the plane shown
  const atX = x => 10 + (x - x0) * 380 / (x1 - x0);         // math units to pixels
  const atY = y => 390 - (y - y0) * 380 / (y1 - y0);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const safe = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const line = (a, b, c, d, o) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="currentColor" opacity="${o}"/>`;
  const dashes = on => on ? ' stroke-dasharray="7 5"' : '';
  const tint = (d, color) => `<path d="${d}" fill="${color}" opacity="0.12"/>`;
  // grid spacing of 1, 2 or 5 (times a power of ten), about 20 squares across
  const spacing = span => { const p = 10 ** Math.floor(Math.log10(span / 20)); return p * [1, 2, 5, 10].find(m => p * m >= span / 20); };
  const axisX = atX(clamp(0, x0, x1)), axisY = atY(clamp(0, y0, y1));
  let g = '';
  const numbers = [];                      // where the axis numbers sit, so point labels can miss them
  const number = (x, y, v) => { numbers.push([x, y, String(v)]); return `<text x="${x}" y="${y}">${v}</text>`; };
  const sx = spacing(x1 - x0), sy = spacing(y1 - y0);
  for (let i = Math.ceil(x0 / sx); i <= x1 / sx; i++) {
    const v = +(i * sx).toPrecision(10);
    g += line(atX(v), 10, atX(v), 390, 0.15);
    if (v && i % 2 === 0) g += number(atX(v), Math.min(axisY + 12, 399), v);
  }
  for (let i = Math.ceil(y0 / sy); i <= y1 / sy; i++) {
    const v = +(i * sy).toPrecision(10);
    g += line(10, atY(v), 390, atY(v), 0.15);
    if (v && i % 2 === 0) g += number(Math.max(axisX - 10, 10), atY(v) + 4, v);
  }
  g += line(axisX, 10, axisX, 390, 0.8) + line(10, axisY, 390, axisY, 0.8);

  const areas = [], labels = [], colors = ['#2563eb', '#16a34a', '#9333ea', '#ea580c'];
  parts(eq).forEach((one, n) => {
    const { v, op, rhs } = split(one);
    const color = colors[n % colors.length];
    const f = parse(rhs);
    const above = op[0] === '>', shade = op !== '=';
    const dash = dashes(dotted || op === '<' || op === '>');
    const stroke = d => `<path d="${d}" fill="none" stroke="${color}" stroke-width="2"${dash}/>`;
    const fill = d => { areas.push(d); return tint(d, color); };
    // the equation written next to its curve, so it reads in black and white too
    const label = (x, y) => labels.push(`<text x="${clamp(x, 60, 340)}" y="${clamp(y, 20, 385)}" fill="${color}" font-size="12" font-weight="bold" stroke="#fff" stroke-width="3" paint-order="stroke">${safe(plainMath(one) || one)}</text>`);
    if (v === 'x') {                       // vertical line such as x > 3
      const k = f(NaN);
      if (k >= x0 && k <= x1) {
        if (shade) g += fill(`M${atX(k)} 10H${above ? 390 : 10}V390H${atX(k)}Z`);
        g += stroke(`M${atX(k)} 10V390`);
        label(atX(k), 30 + n * 16);
      }
      return;
    }
    let d = '', area = '', prev = null;
    const seen = [];                       // points on screen, used to place the label
    const dx = (x1 - x0) / 1520;
    for (let i = 0; i <= 1520; i++) {
      const x = x0 + i * dx, y = f(x);
      if (!Number.isFinite(y)) { prev = null; continue; }
      if (prev !== null && Math.abs(y - prev) > (y1 - y0) / 2) prev = null;   // do not join across a break
      if (shade && prev !== null) {        // one thin strip at a time
        const left = atX(x - dx), edge = above ? 10 : 390;
        area += `M${left} ${atY(clamp(prev, y0, y1))}L${atX(x)} ${atY(clamp(y, y0, y1))}V${edge}H${left}Z`;
      }
      if (y >= y0 && y <= y1) {
        d += (prev !== null && prev >= y0 && prev <= y1 ? 'L' : 'M') + atX(x).toFixed(1) + ' ' + atY(y).toFixed(1);
        seen.push([atX(x), atY(y)]);
      }
      prev = y;
    }
    if (shade) g += fill(area);
    g += stroke(d);
    if (seen.length) { const [lx, ly] = seen[Math.floor((seen.length - 1) * [0.9, 0.25, 0.65, 0.45][n % 4])]; label(lx, ly - 6); }
  });

  if (areas.length > 1) {          // solution of the system: inside every shaded area
    let overlap = '<rect x="10" y="10" width="380" height="380" fill="#f59e0b" opacity="0.55"/>';
    areas.forEach(a => {
      const id = 'clip' + (++clipId);
      overlap = `<clipPath id="${id}"><path d="${a}"/></clipPath><g clip-path="url(#${id})">${overlap}</g>`;
    });
    g += overlap;
  }
  if (geoOn) {
    g += drawGeoShapes(spec, { atX, atY, x0, x1, y0, y1, clamp, safe });
    return `<svg viewBox="0 0 400 400" font-size="10" fill="currentColor" text-anchor="middle">${g}${labels.join('')}</svg>`;
  }
  const inside = P.filter(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
  let path = [];                           // the connected line, in pixels
  if (join && P.length > 1) {
    const id = 'clip' + (++clipId);
    const side = pointSide({ eq, pts, join, shade: pointShade });
    const shape = side && pathShape(P);
    let ends = P;
    // Shading a straight line fills a whole side of the grid, so the line has to reach the edges
    if (shape === 'vertical') ends = [[P[0][0], y0], [P[0][0], y1]];
    if (shape === 'straight') {
      const [[ax, ay], [bx, by]] = [...P].sort((a, b) => a[0] - b[0]).filter((p, i, all) => !i || i === all.length - 1);
      ends = [x0, x1].map(x => [x, ay + (by - ay) * (x - ax) / (bx - ax)]);
    }
    path = ends.map(([x, y]) => [atX(x), atY(y)]);
    g += `<clipPath id="${id}"><rect x="10" y="10" width="380" height="380"/></clipPath>`;
    if (side) {
      const edge = side === 'above' ? `V10H${path[0][0]}` : side === 'below' ? `V390H${path[0][0]}` : side === 'right' ? 'H390V390' : 'H10V390';
      g += `<g clip-path="url(#${id})">${tint('M' + path.join('L') + edge + 'Z', '#dc2626')}</g>`;
    }
    g += `<polyline clip-path="url(#${id})" points="${path.join(' ')}" fill="none" stroke="#dc2626" stroke-width="2"${dashes(dotted)}/>`;
  }
  const spots = parts(eq).length ? inside.map(([x, y]) => [atX(x) + 6, atY(y) - 7])
    : labelSpots(inside.map(([x, y]) => [atX(x), atY(y), `(${x}, ${y})`]), path, numbers);
  inside.forEach(([x, y], i) => g += `<circle cx="${atX(x)}" cy="${atY(y)}" r="4" fill="#dc2626"/><text x="${spots[i][0]}" y="${spots[i][1]}">(${x}, ${y})</text>`);
  return `<svg viewBox="0 0 400 400" font-size="10" fill="currentColor" text-anchor="middle">${g}${labels.join('')}</svg>`;
}

// Same window and grid spacing drawGraph uses, so a hand-placed point lands on a grid line
function graphView(g) {
  const P = typeof isGeo === 'function' && isGeo(g) ? geoPoints(g) : parsePoints(g.pts);
  const R = Math.ceil(Math.max(10, ...P.flat().map(v => Math.abs(v) * 1.1)));
  return g.view || [-R, R, -R, R];
}
function graphSpacing(span) {
  const p = 10 ** Math.floor(Math.log10(span / 20));
  return p * [1, 2, 5, 10].find(m => p * m >= span / 20);
}
function tidyNum(n) {
  return +(Number(n).toPrecision(10));
}
function snapPlotPoint(g, x, y) {
  const view = graphView(g);
  const sx = graphSpacing(view[1] - view[0]), sy = graphSpacing(view[3] - view[2]);
  const snap = (v, step, lo, hi) => tidyNum(Math.max(lo, Math.min(hi, Math.round(v / step) * step)));
  return [snap(x, sx, view[0], view[1]), snap(y, sy, view[2], view[3])];
}
function formatPoints(list) {
  return list.map(([x, y]) => '(' + x + ', ' + y + ')').join(' ');
}

let plotting = null;         // { fig, x, y } while points are being placed by hand

function plotSpeech() {
  return plotting ? 'x ' + plotting.x + ', y ' + plotting.y : '';
}
function paintPlotCursor() {
  if (!plotting?.fig?.isConnected) return;
  const fig = plotting.fig;
  const svg = fig.querySelector('svg');
  if (!svg) return;
  svg.querySelector('.plot-cursor')?.remove();
  const view = graphView(fig.graph);
  const atX = x => 10 + (x - view[0]) * 380 / (view[1] - view[0]);
  const atY = y => 390 - (y - view[2]) * 380 / (view[3] - view[2]);
  const ns = 'http://www.w3.org/2000/svg';
  const mark = document.createElementNS(ns, 'g');
  mark.setAttribute('class', 'plot-cursor');
  const ring = document.createElementNS(ns, 'circle');
  ring.setAttribute('cx', atX(plotting.x));
  ring.setAttribute('cy', atY(plotting.y));
  ring.setAttribute('r', '8');
  ring.setAttribute('fill', 'none');
  ring.setAttribute('stroke', '#b45309');
  ring.setAttribute('stroke-width', '2');
  mark.append(ring);
  svg.append(mark);
  const hint = fig.querySelector('.graph-plot-hint');
  if (hint) hint.textContent = 'Place a point at (' + plotting.x + ', ' + plotting.y + '). Arrow keys move. Enter places the point. Connect joins the points.';
}
function redrawPlottedGraph(fig) {
  const svg = fig.querySelector('svg');
  const next = document.createElement('div');
  next.innerHTML = drawGraph(fig.graph);
  svg.replaceWith(next.firstElementChild);
  const drawn = fig.querySelector('svg');
  drawn.setAttribute('role', 'img');
  drawn.setAttribute('aria-label', describe(fig.graph));
  fig.querySelector('figcaption').textContent = describe(fig.graph);
  fig.querySelector('.graph-remove')?.setAttribute('aria-label', 'Remove ' + describe(fig.graph));
  fig.querySelector('.graph-plot')?.setAttribute('aria-label', (plotting?.fig === fig ? 'Done plotting on ' : 'Plot points on ') + describe(fig.graph));
  fig.querySelector('.graph-connect')?.setAttribute('aria-label', 'Connect the points on ' + describe(fig.graph));
  if (fig.classList.contains('pdf-graph')) {
    const page = fig.parentNode?.dataset?.page || '';
    fig.setAttribute('aria-label', describe(fig.graph) + ' on page ' + page + '. Drag, or Alt plus arrow keys, to move it.');
  }
  showPointStyle(fig);
  paintPlotCursor();
}
function savePlottedGraph(fig) {
  if (fig.classList.contains('pdf-graph')) {
    window.pdfApi?.save?.();
    return;
  }
  readGraphs();
  try { localStorage.setItem(KEY + '-graphs', JSON.stringify(graphs)); } catch (e) {}
  save();
}
function stopPlot(quiet) {
  if (!plotting) return;
  const fig = plotting.fig;
  plotting = null;
  if (!fig?.isConnected) return;
  fig.classList.remove('plotting');
  fig.querySelector('.plot-cursor')?.remove();
  const hint = fig.querySelector('.graph-plot-hint');
  if (hint) { hint.hidden = true; hint.textContent = ''; }
  const btn = fig.querySelector('.graph-plot');
  if (btn) {
    btn.textContent = 'Plot points';
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', 'Plot points on ' + describe(fig.graph));
  }
  const svg = fig.querySelector('svg');
  if (svg) { svg.style.cursor = ''; svg.style.touchAction = ''; }
  if (fig.classList.contains('pdf-graph')) window.pdfApi?.donePlotting?.(fig);
  if (!quiet) announce('Plotting stopped');
}
function startPlot(fig) {
  if (plotting?.fig === fig) { stopPlot(); return; }
  stopPlot(true);
  if (typeof stopDraw === 'function') stopDraw(true);
  const view = graphView(fig.graph);
  const start = snapPlotPoint(fig.graph, 0 >= view[0] && 0 <= view[1] ? 0 : (view[0] + view[1]) / 2,
    0 >= view[2] && 0 <= view[3] ? 0 : (view[2] + view[3]) / 2);
  plotting = { fig, x: start[0], y: start[1] };
  fig.classList.add('plotting');
  fig.tabIndex = 0;
  const btn = fig.querySelector('.graph-plot');
  if (btn) {
    btn.textContent = 'Done';
    btn.setAttribute('aria-pressed', 'true');
    btn.setAttribute('aria-label', 'Done plotting on ' + describe(fig.graph));
  }
  const hint = fig.querySelector('.graph-plot-hint');
  if (hint) hint.hidden = false;
  const svg = fig.querySelector('svg');
  if (svg) { svg.style.cursor = 'crosshair'; svg.style.touchAction = 'none'; }
  paintPlotCursor();
  fig.focus({ preventScroll: true });
  // Bring the whole grid on screen, above the toolbar
  const grid = fig.querySelector('svg').getBoundingClientRect();
  if (grid.top < 0 || grid.bottom > document.querySelector('.toolbar').getBoundingClientRect().top) {
    fig.querySelector('svg').scrollIntoView({ block: 'center' });
  }
  announce('Plotting points. ' + plotSpeech() + '. Arrow keys move. Enter places a point. Mouse or touch also places a point. Connect joins the points.');
}
function movePlotCursor(dx, dy, speak) {
  if (!plotting) return;
  const view = graphView(plotting.fig.graph);
  const sx = graphSpacing(view[1] - view[0]), sy = graphSpacing(view[3] - view[2]);
  const next = snapPlotPoint(plotting.fig.graph, plotting.x + dx * sx, plotting.y + dy * sy);
  plotting.x = next[0];
  plotting.y = next[1];
  paintPlotCursor();
  plotting.fig.focus();
  if (speak) announce(plotSpeech());
}
function placePlotPoint(fig, x, y) {
  if (plotting?.fig !== fig) startPlot(fig);
  const point = snapPlotPoint(fig.graph, x, y);
  plotting.x = point[0];
  plotting.y = point[1];
  const list = parsePoints(fig.graph.pts || '');
  const same = list.some(([px, py]) => px === point[0] && py === point[1]);
  if (!same) list.push(point);
  fig.graph.pts = formatPoints(list);
  redrawPlottedGraph(fig);
  savePlottedGraph(fig);
  fig.focus();
  announce('Point (' + point[0] + ', ' + point[1] + ')' + (same ? ' is already on the graph' : ' placed') +
    (lostShading(fig.graph) ? '. ' + DOUBLES_BACK : ''));
}
function undoPlotPoint(fig) {
  const list = parsePoints(fig.graph.pts || '');
  if (!list.length) return;
  const gone = list.pop();
  fig.graph.pts = formatPoints(list);
  redrawPlottedGraph(fig);
  savePlottedGraph(fig);
  fig.focus();
  announce('Point (' + gone[0] + ', ' + gone[1] + ') removed');
}
function clientToPlot(fig, clientX, clientY) {
  const svg = fig.querySelector('svg');
  const box = svg.getBoundingClientRect();
  const px = (clientX - box.left) / box.width * 400;
  const py = (clientY - box.top) / box.height * 400;
  const view = graphView(fig.graph);
  const x = view[0] + (Math.max(10, Math.min(390, px)) - 10) / 380 * (view[1] - view[0]);
  const y = view[2] + (390 - Math.max(10, Math.min(390, py))) / 380 * (view[3] - view[2]);
  return snapPlotPoint(fig.graph, x, y);
}
function connectPlottedPoints(fig) {
  const list = parsePoints(fig.graph.pts || '');
  if (list.length < 2) {
    announce('Place at least two points before connecting');
    return;
  }
  fig.graph.join = true;
  redrawPlottedGraph(fig);
  savePlottedGraph(fig);
  if (plotting?.fig === fig) fig.focus();
  announce('Points connected' + (lostShading(fig.graph) ? '. ' + DOUBLES_BACK : ''));
}

// Line style and shading for connected points. A graph with an equation has neither button,
// because the signs in the equation already choose both.
const DOUBLES_BACK = 'This path doubles back, so it has no clear above or below. It is not shaded.';
const lostShading = g => !!g.shade && !!g.join && pathShape(parsePoints(g.pts)) === 'doubled';
const canStyle = g => !!g.join && pathShape(parsePoints(g.pts)) !== 'dot';
// Show the current choices on the buttons, and a note when a choice cannot be used
function showPointStyle(fig, note = '') {
  const line = fig.querySelector('.graph-line'), shade = fig.querySelector('.graph-shade');
  if (!line) return;
  const g = fig.graph;
  line.textContent = 'Line: ' + (g.dotted ? 'dotted' : 'solid');
  shade.textContent = 'Shading: ' + (pointSide(g) || 'none');
  [line, shade].forEach(btn => {
    btn.setAttribute('aria-disabled', String(!canStyle(g)));
    btn.setAttribute('aria-label', btn.textContent + '. ' + describe(g));
  });
  const box = fig.querySelector('.graph-note');
  box.textContent = note || (lostShading(g) ? DOUBLES_BACK : '');
  box.hidden = !box.textContent;
}
function changePointStyle(fig, change) {
  const g = fig.graph;
  const problem = !canStyle(g) ? 'Connect at least two points first. Then the line can be dotted or shaded.'
    : change === 'shade' && pathShape(parsePoints(g.pts)) === 'doubled' ? DOUBLES_BACK : '';
  if (problem) { showPointStyle(fig, problem); announce(problem); return; }
  if (change === 'line') g.dotted = !g.dotted;
  else {
    g.shade = { above: 'below', below: '' }[g.shade] ?? 'above';
    if (!g.shade) delete g.shade;
  }
  redrawPlottedGraph(fig);
  savePlottedGraph(fig);
  const side = pointSide(g);
  announce(change === 'line' ? (g.dotted ? 'Dotted line' : 'Solid line') : side ? 'Shaded ' + side : 'No shading');
}
function decorateGraph(fig) {
  if (!fig?.graph || fig.querySelector('.graph-plot')) return;
  if (typeof isGeo === 'function' && isGeo(fig.graph) && typeof decorateGeo === 'function') {
    decorateGeo(fig);
    return;
  }
  const remove = fig.querySelector('.graph-remove');
  const plot = document.createElement('button');
  plot.type = 'button';
  plot.className = 'graph-plot';
  plot.textContent = 'Plot points';
  plot.setAttribute('aria-pressed', 'false');
  plot.setAttribute('aria-label', 'Plot points on ' + describe(fig.graph));
  const connect = document.createElement('button');
  connect.type = 'button';
  connect.className = 'graph-connect';
  connect.textContent = 'Connect';
  connect.setAttribute('aria-label', 'Connect the points on ' + describe(fig.graph));
  const hint = document.createElement('p');
  hint.className = 'graph-plot-hint';
  hint.hidden = true;
  remove.before(plot);
  remove.before(connect);
  fig.append(hint);
  plot.addEventListener('click', e => {
    e.stopPropagation();
    startPlot(fig);
  });
  connect.addEventListener('click', e => {
    e.stopPropagation();
    connectPlottedPoints(fig);
  });
  if (!parts(fig.graph.eq).length) {
    ['line', 'shade'].forEach(change => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'graph-' + change;
      btn.addEventListener('click', e => {
        e.stopPropagation();
        changePointStyle(fig, change);
      });
      remove.before(btn);
    });
    const note = document.createElement('p');
    note.className = 'graph-note';
    fig.append(note);
    showPointStyle(fig);
  }
  fig.addEventListener('pointerdown', e => {
    if (!fig.classList.contains('plotting') || !e.target.closest('svg')) return;
    e.preventDefault();
    e.stopPropagation();
    const point = clientToPlot(fig, e.clientX, e.clientY);
    placePlotPoint(fig, point[0], point[1]);
  });
}
window.addEventListener('keydown', e => {
  if (!plotting) return;
  const fig = plotting.fig;
  const focus = document.activeElement;
  if (!fig.contains(focus) && focus !== fig) return;
  if (e.key === 'Escape') {
    stopPlot();
    fig.querySelector('.graph-plot')?.focus();
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (move && !e.altKey && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    e.stopImmediatePropagation();
    movePlotCursor(move[0], move[1], true);
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && focus?.tagName !== 'BUTTON') {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) placePlotPoint(fig, plotting.x, plotting.y);   // Enter may still be held from opening the grid
    return;
  }
  if ((e.key === 'Backspace' || e.key === 'Delete') && parsePoints(fig.graph.pts || '').length) {
    e.preventDefault();
    e.stopImmediatePropagation();
    undoPlotPoint(fig);
  }
}, true);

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
  if (plotting && sheet.contains(plotting.fig)) stopPlot(true);
  if (typeof drawing !== 'undefined' && drawing && sheet.contains(drawing.fig) && typeof stopDraw === 'function') stopDraw(true);
  sheet.querySelectorAll(':scope > figure').forEach(f => f.remove());
  const all = lines();
  graphs.forEach((g, i) => {
    const fig = document.createElement('figure');
    fig.innerHTML = drawGraph(g) + '<figcaption></figcaption><button type="button" class="graph-remove">Remove graph</button>';
    fig.querySelector('figcaption').textContent = describe(g);
    const svg = fig.querySelector('svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', describe(g));
    fig.querySelector('.graph-remove').setAttribute('aria-label', 'Remove ' + describe(g));
    fig.querySelector('.graph-remove').onclick = () => {
      const gone = describe(g);
      readGraphs(); graphs.splice(i, 1); showGraphs();
      announce(gone + ' removed');
    };
    fig.graph = g;
    decorateGraph(fig);
    sheet.insertBefore(fig, all[g.after ?? all.length] || null);
  });
  // always leave a line to carry on with below a graph
  if (sheet.lastElementChild?.tagName === 'FIGURE') addLine(sheet.lastElementChild);
  refreshLineLabels();
  try { localStorage.setItem(KEY + '-graphs', JSON.stringify(graphs)); } catch (e) {}
  save();
}

// Graph dialog. Offer the math already on the current worksheet line,
// or on the focused PDF answer while a PDF is open.
const graphBox = document.getElementById('graphBox');
const graphHint = document.getElementById('graphHint');
const useLineBtn = document.getElementById('useLineBtn');
function pdfOpen() {
  return document.body.classList.contains('pdf-open');
}
// The focused PDF answer, if it is still on the open pages
function focusedPdfAnswer() {
  return active && active.tagName === 'MATH-FIELD' && active.isConnected && active.closest('#pdfPages')
    ? active : null;
}
function currentLineMath() {
  // While a PDF is open, never read the hidden typed worksheet
  if (pdfOpen()) {
    const field = focusedPdfAnswer();
    return field && field.value ? field.value : '';
  }
  const field = active && active.tagName === 'MATH-FIELD' && active.parentNode === sheet ? active : lastLine();
  return field && field.value ? field.value : '';
}
function fillGraphFromLine() {
  const raw = currentLineMath();
  const box = document.getElementById('eqIn');
  if (!raw) { box.value = ''; return; }
  const plain = plainMath(raw) || raw;
  // An unfinished blank, such as an empty fraction box, cannot be graphed yet
  try {
    parts(plain).forEach(one => parse(split(one).rhs));
    box.value = plain;
  } catch (e) {
    box.value = '';
    const note = pdfOpen()
      ? 'The current answer is not a complete equation yet'
      : 'The current line is not a complete equation yet';
    if (graphBox.open) { announce(note); return; }
    // Orca can miss a message while a window is opening, but it always reads the box that gets focus
    box.setAttribute('aria-description', note);
    box.addEventListener('blur', () => box.removeAttribute('aria-description'), { once: true });
  }
}
// The Graph window talks about a typed line, or about the focused PDF answer
function setGraphCopy() {
  if (pdfOpen()) {
    graphHint.textContent = 'The focused PDF answer is filled in when it has math. Fractions such as y = (1/2)x and the stored fraction form both work.';
    useLineBtn.textContent = 'Use current answer';
  } else {
    graphHint.textContent = 'The current worksheet line is filled in when it has math. Fractions such as y = (1/2)x and the stored fraction form both work.';
    useLineBtn.textContent = 'Use current line';
  }
}
document.getElementById('graphBtn').addEventListener('click', () => {
  setGraphCopy();
  fillGraphFromLine();
  graphBox.showModal();
});
useLineBtn.addEventListener('click', fillGraphFromLine);
// Check the typed equation, then add the graph on the PDF page or under the current typed line
document.getElementById('plotBtn').addEventListener('click', () => {
  const g = { eq: document.getElementById('eqIn').value, pts: document.getElementById('ptsIn').value,
              join: document.getElementById('joinIn').checked,
              dotted: document.getElementById('dotIn').checked };
  // optional zoom: blank boxes keep the usual -10 to 10
  const typed = ['x0', 'x1', 'y0', 'y1'].map(id => document.getElementById(id).value.trim());
  if (typed.some(v => v !== '')) {
    const view = typed.map((v, i) => v === '' ? (i % 2 ? 10 : -10) : Number(v));
    if (!(view[0] < view[1] && view[2] < view[3])) { alert('In each range, the first number must be smaller'); return; }
    g.view = view;
  }
  if (!g.eq.trim() && !parsePoints(g.pts).length) { alert('Type an equation, or points like (1,2) (2,2)'); return; }
  try { parts(g.eq).forEach(one => parse(split(one).rhs)); }
  catch (e) { alert('Could not read that equation. Try something like y = 2x + 1'); return; }
  // A PDF graph is drawn on the open page, not in the hidden typed worksheet
  if (pdfOpen()) {
    const fig = window.pdfApi?.addGraph(g);
    if (!fig) { alert('Could not draw that graph on the PDF'); return; }
    announce(describe(g) + ' added');
    graphBox.close();
    // The graph could not take focus behind the open window. Now Alt and the arrow keys can move it.
    fig.focus();
    return;
  }
  // put the graph under the current line and carry on below it
  readGraphs();
  const at = lines().indexOf(active);
  // on an empty line the graph goes above it, so no blank gap is left
  g.after = at < 0 ? lines().length : at + (lines()[at].value === '' ? 0 : 1);
  graphs.push(g);
  graphs.sort((a, b) => a.after - b.after);
  announce(describe(g) + ' added');
  showGraphs();
  graphBox.close();
  setTimeout(() => go(lines()[g.after]), 0);
});
// Closing a window puts focus back on the math line it was opened from, and MathLive takes focus
// again a moment after a line gets it. Keys meant for the grid would then type on that line,
// so the lines cannot take focus while the window closes.
function closeGraphBoxForPlotting() {
  const work = [sheet, document.getElementById('pdfPages')];
  work.forEach(el => { el.inert = true; });
  graphBox.close();
  work.forEach(el => { el.inert = false; });
}
// A blank grid for placing points by hand. The equation window stays as it is.
document.getElementById('plotPointsBtn').addEventListener('click', () => {
  const g = { eq: '', pts: '', join: false, dotted: document.getElementById('dotIn').checked };
  const typed = ['x0', 'x1', 'y0', 'y1'].map(id => document.getElementById(id).value.trim());
  if (typed.some(v => v !== '')) {
    const view = typed.map((v, i) => v === '' ? (i % 2 ? 10 : -10) : Number(v));
    if (!(view[0] < view[1] && view[2] < view[3])) { alert('In each range, the first number must be smaller'); return; }
    g.view = view;
  }
  if (pdfOpen()) {
    const fig = window.pdfApi?.addGraph(g);
    if (!fig) { alert('Could not draw that graph on the PDF'); return; }
    closeGraphBoxForPlotting();
    startPlot(fig);
    return;
  }
  readGraphs();
  const at = lines().indexOf(active);
  g.after = at < 0 ? lines().length : at + (lines()[at].value === '' ? 0 : 1);
  graphs.push(g);
  graphs.sort((a, b) => a.after - b.after);
  showGraphs();
  closeGraphBoxForPlotting();
  const fig = [...sheet.querySelectorAll(':scope > figure')].find(el => el.graph === g)
    || [...sheet.querySelectorAll(':scope > figure')].at(-1);
  if (fig) startPlot(fig);
});
// A blank grid for school geometry. Equation graphing and Plot points stay as they are.
document.getElementById('geometryBtn').addEventListener('click', () => {
  const g = { kind: 'geometry', eq: '', pts: '', join: false, dotted: false, geo: typeof emptyGeo === 'function' ? emptyGeo() : {} };
  const typed = ['x0', 'x1', 'y0', 'y1'].map(id => document.getElementById(id).value.trim());
  if (typed.some(v => v !== '')) {
    const view = typed.map((v, i) => v === '' ? (i % 2 ? 10 : -10) : Number(v));
    if (!(view[0] < view[1] && view[2] < view[3])) { alert('In each range, the first number must be smaller'); return; }
    g.view = view;
  }
  if (pdfOpen()) {
    const fig = window.pdfApi?.addGraph(g);
    if (!fig) { alert('Could not draw that geometry figure on the PDF'); return; }
    closeGraphBoxForPlotting();
    startDraw(fig);
    return;
  }
  readGraphs();
  const at = lines().indexOf(active);
  g.after = at < 0 ? lines().length : at + (lines()[at].value === '' ? 0 : 1);
  graphs.push(g);
  graphs.sort((a, b) => a.after - b.after);
  showGraphs();
  closeGraphBoxForPlotting();
  const fig = [...sheet.querySelectorAll(':scope > figure')].find(el => el.graph === g)
    || [...sheet.querySelectorAll(':scope > figure')].at(-1);
  if (fig) startDraw(fig);
});

// Mark where fractions, roots and powers end, so (a/b)/c and a/(b/c) do not sound the same.
// MathLive says "End fraction" and "End square root" only when a part holds more than one
// item, so an empty {} is added as a second item. It never says where a power ends.
function markGroups(latex, nested = false) {
  let out = '', i = 0;
  const readGroup = () => {
    const start = i + 1;
    let depth = 0;
    do {
      if (latex[i] === '\\') i++;
      else if (latex[i] === '{') depth++;
      else if (latex[i] === '}') depth--;
      i++;
    } while (depth && i < latex.length);
    return latex.slice(start, i - 1);
  };
  while (i < latex.length) {
    const head = /^(\\frac|\\sqrt(\[[^\]]*\])?|\^)(?=\{)/.exec(latex.slice(i))?.[0];
    if (!head) {
      const size = latex[i] === '\\' ? 2 : 1;       // keep \{ and \} out of the brace count
      out += latex.slice(i, i + size);
      i += size;
      continue;
    }
    i += head.length;
    const parts = [readGroup()];
    if (head === '\\frac' && latex[i] === '{') parts.push(readGroup());
    if (head === '^') {
      // One symbol needs no end mark, MathLive already closes a number with "power",
      // and the top of a sum or integral is a limit
      const short = /^(\\?[a-zA-Z]+|\\frac\d\d|\\placeholder\{\}|\d.*|\W?)$/.test(parts[0]);
      const limit = /\\(sum|prod|int)\s*(_(\{([^{}]|\{[^{}]*\})*\}|[^{]))?$/.test(out);
      out += '^{' + markGroups(parts[0]) + (short || limit ? '' : '\\text{. End power}') + '}';
    } else {
      const long = nested || parts.some(part => /\\frac|\\sqrt/.test(part));
      out += head + parts.map(part => '{' + markGroups(part, true) + (long ? '{}' : '') + '}').join('');
    }
  }
  return out;
}

// Spoken form of LaTeX, such as "x squared plus 1". The words come from MathLive.
function spokenLatex(latex) {
  // MathLive says nothing for these, so x ≠ 3 would be read as "x 3" and a system as silence
  const readable = String(latex || '')
    .replace(/\\neq?(?![a-zA-Z])/g, '\\text{ not equal to }')
    .replace(/\\(underline|overline)(?=\{)/g, '')
    .replace(/\\begin\{cases\}/g, '\\begin{array}{l}').replace(/\\end\{cases\}/g, '\\end{array}');
  try {
    return MathLive.convertLatexToSpeakableText(markGroups(readable))
      .replace(/(\S)(?=(Open|Close|Vertical) )/g, '$1 ')
      .replace(/\s+/g, ' ').replace(/ (?=[.,;])/g, '').replace(/\.{2,}/g, '.').trim();
  } catch (e) { return ''; }
}
const spokenMath = field => spokenLatex(field?.value);

// MathLive copies the selected math into its hidden typing box as LaTeX, and a screen reader
// reads that box. The LaTeX there is never used: copying reads the math itself.
document.addEventListener('selection-change', e => {
  const sink = e.target.shadowRoot?.querySelector('[part="keyboard-sink"]');
  if (!sink?.textContent) return;
  sink.textContent = spokenLatex(e.target.getValue(e.target.selection, 'latex'));
  getSelection().selectAllChildren(sink);
}, true);

// Speak a message to screen reader users
let sayTimer = null;
function announce(message) {
  clearTimeout(sayTimer);
  // A focus change makes a screen reader drop a waiting message, so let focus settle first
  sayTimer = setTimeout(() => {
    const box = document.getElementById('say');
    // Never blank the box first: Orca can catch it empty and then skip the message.
    // The added space makes a repeated message count as a change.
    box.textContent = box.textContent === message ? message + '\u00a0' : message;
  }, 250);
}
// An open dialog hides the rest of the page from screen readers, so the message box has to be
// inside it. Dropping the old message keeps it from being read again after the move.
function moveSay() {
  const box = document.getElementById('say');
  box.textContent = '';
  (document.querySelector('dialog[open]') || document.body).append(box);
}

// Text version of a graph, for its caption and screen readers
function describe(graph) {
  if (typeof isGeo === 'function' && isGeo(graph) && typeof describeGeo === 'function') return describeGeo(graph);
  const { eq, pts, join, dotted, shade } = graph;
  const list = parts(eq).map(one => {
    const { v, op } = split(one);
    const side = v === 'x' ? (op[0] === '>' ? 'right' : 'left') : (op[0] === '>' ? 'above' : 'below');
    return (plainMath(one) || one) + (dotted || op === '<' || op === '>' ? ', dotted line' : '') + (op === '=' ? '' : ', shaded ' + side);
  });
  const P = parsePoints(pts).map(([x, y]) => '(' + x + ', ' + y + ')');
  const side = pointSide({ eq, pts, join, shade });
  const style = list.length ? '' : (dotted ? ', dotted line' : '') + (side ? ', shaded ' + side : '');
  return 'Graph' + (list.length ? ' of ' + list.join('; and ') : '') +
    (P.length ? ' with points ' + P.join(', ') + (join && P.length > 1 ? ', connected in order' + style : '') : '');
}

// --- Lines ---
// Create a math line below "after", optionally filled with saved math
function addLine(after, value = '') {
  const f = document.createElement('math-field');
  sheet.insertBefore(f, after ? after.nextSibling : null);
  f.mathVirtualKeyboardPolicy = matchMedia('(pointer: coarse)').matches ? 'auto' : 'manual';  // touch: open on tap. Load-time open or closed is set after the keyboard is ready.
  f.mathModeSpace = '\\:';          // space bar leaves a gap
  f.value = value;
  nameMathField(f);
  f.addEventListener('focusin', () => nameMathField(f));
  // The menu's own Background option only highlights math, so swap it out
  f.menuItems = [
    ...f.menuItems.filter(item => item.id !== 'background-color'),
    colorMenu('page-color', 'Background color', 'page'),
    colorMenu('sheet-color', 'Worksheet color', 'paper')
  ];

  f.addEventListener('focusin', () => {
    active = f;
    lines().forEach(l => l.classList.toggle('current', l === f));
    // Mouse keys type through the keyboard connection, which drops when focus moves
    if (window.mathVirtualKeyboard?.visible) window.mathVirtualKeyboard.connect();
  });
  f.addEventListener('input', save);

  // Add row on a long-division template inserts a full step, even if the cursor is inside a cell
  const run = f.executeCommand.bind(f);
  f.executeCommand = (sel, ...rest) => {
    const name = Array.isArray(sel) ? sel[0] : sel;
    if ((name === 'addRowAfter' || name === 'add-row-after') && isLongDiv(f)) return addLongDivStep(f);
    return run(sel, ...rest);
  };

  // Enter adds a line; Backspace or Delete removes an empty one
  f.addEventListener('keydown', e => {
    if (e.key === 'Enter' && f.mode !== 'latex') {
      e.preventDefault();
      e.stopPropagation();
      newLine();
    } else if ((e.key === 'Backspace' || e.key === 'Delete') && f.value === '' && lines().length > 1) {
      e.preventDefault();
      const i = lines().indexOf(f);
      const prev = lines()[i - 1];
      const next = lines()[i + 1];
      f.remove();
      refreshLineLabels();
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

// Add a line under the current one and move to it.
// While a PDF is open, the same button adds an answer box on the open PDF.
function newLine() {
  if (document.body.classList.contains('pdf-open')) {
    window.pdfApi?.addAnswer?.();
    return;
  }
  go(addLine(active && active.parentNode === sheet ? active : lastLine()));
  refreshLineLabels();
  announce('New line ' + (lines().indexOf(active) + 1));
  save();
  active.scrollIntoView({ block: 'nearest' });
}

// True when this line holds a long-division template, including older saved ones
function isLongDiv(field) {
  const value = field?.value || '';
  return /\\begin\{array\}/.test(value) && /\\enclose\{longdiv\}|\\overline\{\)|\\big\)/.test(value);
}

// Add a full subtract-and-bring-down step under the dividend, even if the cursor
// is inside a blank. A single Add row would only add one line.
function addLongDivStep(field) {
  const value = field.value;
  const end = value.lastIndexOf('\\end{array}');
  if (end < 0) return false;
  const step = value.includes('&')
    ? '\\\\ &\\underline{-\\placeholder{}}\\\\ &\\placeholder{}'
    : '\\\\ \\underline{-\\placeholder{}}\\\\ \\placeholder{}';
  field.setValue(value.slice(0, end) + step + value.slice(end));
  field.focus();
  field.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

// --- Page setup: runs once MathLive has loaded ---
customElements.whenDefined('math-field').then(() => {
  // MathLive resolves a relative folder against mathlive.min.js, which already
  // lives in vendor/mathlive/. Use the full folder address so fonts and key
  // sounds load from vendor/mathlive/, including on GitHub Pages.
  const pageUrl = new URL(location.href);
  if (!pageUrl.pathname.endsWith('/')) {
    pageUrl.pathname = /\.[a-z0-9]+$/i.test(pageUrl.pathname)
      ? pageUrl.pathname.replace(/[^/]+$/, '')
      : pageUrl.pathname + '/';
  }
  MathfieldElement.fontsDirectory = new URL('vendor/mathlive/fonts/', pageUrl).href;
  MathfieldElement.soundsDirectory = new URL('vendor/mathlive/sounds/', pageUrl).href;

  // Paint the last single-worksheet save first, so the page is not blank.
  // Older copies still store the lines in math-worksheet and the graphs in
  // math-worksheet-graphs. The worksheet list in math-worksheet-sheets takes
  // over later, after this first paint.
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
  (saved.length ? saved : ['']).forEach(v => addLine(sheet.lastElementChild, v));
  try { graphs = JSON.parse(localStorage.getItem(KEY + '-graphs')) || []; showGraphs(); } catch (e) {}
  refreshLineLabels();
  go(lastLine());

  // Click the blank paper to keep working underneath
  sheet.addEventListener('click', e => {
    if (e.target !== sheet) return;
    const last = lastLine();
    if (last.value === '') go(last);
    else { active = last; newLine(); }
  });

  // Stop toolbar buttons from stealing the cursor. The .swatch exception is
  // leftover from color pickers that used to sit in the toolbar. Those pickers
  // now live in Appearance, and nothing on the page uses .swatch.
  document.querySelector('.toolbar').addEventListener('pointerdown', e => {
    if (!e.target.closest('.swatch')) e.preventDefault();
  });

  // MathLive Tab jumps from one math line to the next and skips a graph in between.
  // Stop on the graph's Plot points button going forward, and on Remove going back.
  // Tab can leave a line before the caret is at the end,
  // and MathLive can move focus again after the button, so check once more after the key.
  let tabFromField = null;
  let tabFromShift = false;
  let tabSerial = 0;
  function graphBeside(field, shift) {
    const beside = shift ? field.previousElementSibling : field.nextElementSibling;
    if (!beside?.matches?.('figure')) return null;
    return beside.querySelector(shift ? '.graph-remove' : '.graph-plot') || beside.querySelector('.graph-remove');
  }
  function parkOnSkippedGraph() {
    const field = tabFromField;
    const shift = tabFromShift;
    if (!field?.isConnected) return;
    const btn = graphBeside(field, shift);
    if (!btn) return;
    const active = document.activeElement;
    if (active === btn || btn.contains(active)) return;
    // Focus left this line for another math line, so the graph was skipped
    if (active?.tagName === 'MATH-FIELD' && active.parentNode === sheet && active !== field) btn.focus();
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || window.mathVirtualKeyboard?.visible) return;
    if (document.querySelector('dialog[open]')) return;
    const path = e.composedPath?.() || [];
    const field = path.find(node => node.tagName === 'MATH-FIELD');
    if (!field || field.parentNode !== sheet) return;
    tabFromField = field;
    tabFromShift = e.shiftKey;
    tabSerial += 1;
    // Only take Tab when the caret is already at the edge the key would leave from
    if (!e.shiftKey && field.position !== field.lastOffset) return;
    if (e.shiftKey && field.position !== 0) return;
    const btn = graphBeside(field, e.shiftKey);
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    tabFromField = null;
    btn.focus();
  }, true);
  document.addEventListener('keyup', e => {
    if (e.key !== 'Tab') return;
    const serial = tabSerial;
    parkOnSkippedGraph();
    // MathLive can still move focus after keyup
    requestAnimationFrame(() => {
      if (serial !== tabSerial) return;
      parkOnSkippedGraph();
    });
    setTimeout(() => {
      if (serial !== tabSerial) return;
      parkOnSkippedGraph();
      tabFromField = null;
    }, 80);
  }, true);

  // Keep Tab inside an open dialog, and put focus back on the button that opened it
  let dialogOpener = null;
  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.addEventListener('keydown', e => {
      if (e.key !== 'Tab' || !dialog.open) return;
      const items = [...dialog.querySelectorAll('button, input, select, textarea, [href], [tabindex]:not([tabindex="-1"])')]
        .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
    dialog.addEventListener('close', () => {
      moveSay();
      // Leave focus alone when the page already moved it, such as onto a new line after Draw graph
      const active = document.activeElement;
      const lost = !active || active === document.body || dialog.contains(active);
      if (lost && dialogOpener && document.contains(dialogOpener)) dialogOpener.focus();
      dialogOpener = null;
    });
  });
  const openDialog = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () {
    dialogOpener = document.activeElement;
    openDialog.call(this);
    moveSay();
  };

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
       // Quotient over the dividend, divisor and a clear ) bracket, then two
       // subtract-and-bring-down steps under the matching digits. Add row adds another full step.
       { label: 'Long ÷', width: 2, tooltip: 'long division',
         insert: '\\begin{array}{r@{\\;}l}&' + P + '\\\\ ' + P + '\\big) &\\overline{' + P + '}'
           + ('\\\\ &\\underline{-' + P + '}\\\\ &' + P).repeat(2) + '\\end{array}' },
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

  // MathLive's reported height leaves out the keyboard's top padding, so the
  // visible keys sit a few pixels higher than that number. Key rows can also
  // stick out below a short screen, so include the lowest visible key.
  function visualKeyboardHeight() {
    const backdrop = document.querySelector('.ML__keyboard.is-visible .MLK__backdrop');
    if (!backdrop) return window.mathVirtualKeyboard?.boundingRect.height || 0;
    return Math.max(0, Math.round(window.innerHeight - backdrop.getBoundingClientRect().top));
  }
  function naturalKeyboardHeight() {
    const reported = kb.boundingRect.height || 0;
    const backdrop = document.querySelector('.ML__keyboard.is-visible .MLK__backdrop');
    if (!backdrop) return reported;
    const top = backdrop.getBoundingClientRect().top;
    let bottom = Math.max(window.innerHeight, backdrop.getBoundingClientRect().bottom);
    backdrop.querySelectorAll('.MLK__keycap, .layer-switch, .MLK__toolbar, .action').forEach(el => {
      if (!el.getClientRects().length) return;
      bottom = Math.max(bottom, el.getBoundingClientRect().bottom);
    });
    return Math.max(reported, Math.round(bottom - top));
  }
  // Sit the action bar on the visible keyboard, and on a short sideways phone
  // leave room for the bar and a line of work. Keys stay large; extra rows scroll.
  function placeToolbarAboveKeyboard() {
    const reported = kb.boundingRect.height;
    const wasOpen = document.body.classList.contains('kb-open');
    const bar = document.querySelector('.toolbar');
    const open = reported > 0;
    // With the keyboard open the bar shrinks to a few buttons, to show more page
    document.body.classList.toggle('kb-open', open);
    const keyboardBtn = document.getElementById('keyboardBtn');
    keyboardBtn.textContent = open ? 'Close keyboard' : 'Math keyboard';
    keyboardBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.body.classList.remove('kb-capped');
    document.documentElement.style.removeProperty('--kb-cap');
    // Measure the keyboard after a previous cap is cleared
    void document.body.offsetHeight;
    if (!open) {
      bar.style.bottom = '';
      document.body.style.paddingBottom = '';
      document.documentElement.style.removeProperty('--kb-scroll-margin');
      return wasOpen;
    }
    let used = visualKeyboardHeight() || reported;
    const natural = naturalKeyboardHeight() || used;
    // innerHeight <= 500 is a phone held sideways
    if (window.innerHeight <= 500) {
      const roomForPage = 100;
      const maxKb = Math.max(168, window.innerHeight - bar.offsetHeight - roomForPage);
      if (natural > maxKb) {
        document.documentElement.style.setProperty('--kb-cap', maxKb + 'px');
        document.body.classList.add('kb-capped');
        used = visualKeyboardHeight() || maxKb;
      }
    }
    bar.style.bottom = used + 'px';
    const hideBelow = used + bar.offsetHeight + 16;
    document.body.style.paddingBottom = hideBelow + 'px';
    // Keep the line being typed above the bar, not under it
    document.documentElement.style.setProperty('--kb-scroll-margin', hideBelow + 'px');
    revealActiveLine();
    window.mathVirtualKeyboard.connect();
    watchMathKeyboard();
    prepareMathKeyboard();
    // Height can change while the keyboard stays open; announce only when it first appears
    if (!wasOpen) announce('Math keyboard open. Tab to the keys, then use the arrow keys and Enter.');
    return wasOpen;
  }
  // Touch lines reopen the keyboard while they stay focused. After a close,
  // keep it closed until the person opens it again.
  let holdClosed = false;
  function showMathKeyboard() {
    holdClosed = false;
    active?.focus();
    kb.show();
  }
  function hideMathKeyboard() {
    holdClosed = true;
    kb.hide();
  }
  // A tap on a math line is the person opening the keyboard
  document.addEventListener('pointerdown', e => {
    const path = e.composedPath?.() || [];
    if (path.some(node => node?.tagName === 'MATH-FIELD')) holdClosed = false;
  }, true);

  // Keep the action bar sitting just above the keyboard
  kb.addEventListener('geometrychange', () => {
    if (holdClosed && kb.visible) {
      kb.hide();
      return;
    }
    placeToolbarAboveKeyboard();
    // The backdrop finishes moving after this event, so place the bar again
    requestAnimationFrame(() => placeToolbarAboveKeyboard());
  });
  window.addEventListener('resize', () => {
    if (window.mathVirtualKeyboard?.visible) placeToolbarAboveKeyboard();
  });

  // Text switches the current line between words and math
  // --- Bottom bar buttons ---
  function syncTextBtn() {
    const btn = document.getElementById('textBtn');
    const text = active?.mode === 'text';
    btn.textContent = text ? 'Math' : 'Text';
    btn.setAttribute('aria-pressed', text ? 'true' : 'false');
    btn.setAttribute('aria-label', text ? 'Switch to math' : 'Switch to text');
  }
  document.getElementById('textBtn').addEventListener('click', () => {
    // A PDF can open with no answer selected. Add one, so Text still works.
    if (pdfOpen() && !focusedPdfAnswer() && !window.pdfApi?.addAnswer?.()) return;
    if (!active) return;
    active.focus();
    active.executeCommand(['switchMode', active.mode === 'text' ? 'math' : 'text']);
    nameMathField(active);
    syncTextBtn();
    announce(active.mode === 'text' ? 'Text mode' : 'Math mode');
  });
  // Capture, because MathLive keeps focusin from bubbling to the document
  document.addEventListener('focusin', e => {
    if (e.target?.tagName === 'MATH-FIELD' || e.target?.closest?.('math-field')) syncTextBtn();
  }, true);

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
    if (kb.visible) {
      hideMathKeyboard();
      active?.focus();
      announce('Math keyboard closed');
    } else {
      showMathKeyboard();
    }
  });

  // Same phone layout as the stylesheet: a narrow screen, or a phone held sideways.
  // Tablets and desktops start with the math keyboard open. Phones wait until
  // the person opens it with Math keyboard.
  if (!matchMedia('(max-width: 600px), (max-height: 500px)').matches) {
    showMathKeyboard();
  } else {
    // A math line already has focus. Keep a phone's keyboard closed until it is opened.
    hideMathKeyboard();
  }

  // On-screen keys are plain boxes by default, so give them names and keyboard control
  let keyboardWatch = null;
  // MathLive draws the on-screen keyboard. This finds that keyboard so the keys
  // can be named and reached from the keyboard.
  function mathKeyboard() {
    return document.querySelector('.ML__keyboard');
  }
  // Keys that are actually on screen. Layer tabs, including the current tab,
  // are included because they switch the visible keys.
  function keyboardItems() {
    const root = mathKeyboard();
    if (!root) return [];
    return [...root.querySelectorAll('.MLK__keycap, .layer-switch, .left > .selected, .action')]
      .filter(el => el.getClientRects().length);
  }
  function keyLabel(el) {
    const tip = el.getAttribute('data-tooltip');
    if (tip) return tip;
    // Icon-only keys, such as Delete, have no visible text
    if (el.querySelector('use[*|href="#svg-delete-backward"], use[href="#svg-delete-backward"]')) return 'Delete';
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (text) return text;
    return 'Math key';
  }
  // Name each visible key and keep only one in the Tab order, so Tab reaches
  // the keyboard once and the arrow keys then move between keys.
  function prepareMathKeyboard() {
    const root = mathKeyboard();
    if (!root || !root.classList.contains('is-visible')) return;
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'Math keyboard');
    root.querySelectorAll('svg').forEach(svg => svg.setAttribute('aria-hidden', 'true'));
    const items = keyboardItems();
    const current = items.findIndex(el => el.tabIndex === 0);
    items.forEach((el, i) => {
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', keyLabel(el));
      if (el.classList.contains('selected') || el.classList.contains('layer-switch')) {
        el.setAttribute('aria-pressed', el.classList.contains('selected') ? 'true' : 'false');
      }
      el.tabIndex = i === (current < 0 ? 0 : current) ? 0 : -1;
    });
  }
  // Move by one visible key and wrap, so the keyboard can be used without a mouse.
  function moveKeyboardFocus(from, delta) {
    const items = keyboardItems();
    if (!items.length) return;
    const at = Math.max(0, items.indexOf(from));
    const next = items[(at + delta + items.length) % items.length];
    items.forEach(el => { el.tabIndex = -1; });
    next.tabIndex = 0;
    next.focus();
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  // Scroll the window so the line being typed sits above the action bar
  function revealActiveLine() {
    if (!active) return;
    const bar = document.querySelector('.toolbar');
    const rect = active.getBoundingClientRect();
    const limit = bar.getBoundingClientRect().top - 8;
    if (rect.bottom > limit) window.scrollBy(0, rect.bottom - limit);
    else if (rect.top < 8) window.scrollBy(0, rect.top - 8);
  }
  // Turn a MathLive key definition into the command that key would type
  function keyCommand(cap) {
    const kb = window.mathVirtualKeyboard;
    const chosen = kb.isShifted && cap.shift ? cap.shift : cap;
    // focus stays on the key, so the next symbol does not require tabbing back
    const opts = { focus: false, feedback: true, scrollIntoView: true, mode: 'math', format: 'latex' };
    if (typeof chosen === 'string') return ['insert', chosen, opts];
    if (chosen.command) return chosen.command;
    if (chosen.insert) return ['insert', chosen.insert, opts];
    if (chosen.key) return ['typedText', chosen.key, { focus: false, feedback: true, simulateKeystroke: true }];
    if (chosen.latex) return ['insert', chosen.latex, opts];
    if (chosen.label) return ['typedText', chosen.label, { focus: false, feedback: true, simulateKeystroke: true }];
    return null;
  }
  // MathLive keeps focus on the math line, so blur it before a key can take focus again
  function focusKeyboardItem(el) {
    const field = active;
    field?.blur();
    field?.shadowRoot?.querySelector('[part="keyboard-sink"]')?.blur();
    keyboardItems().forEach(item => { item.tabIndex = item === el ? 0 : -1; });
    el.tabIndex = 0;
    el.focus();
    // A sideways phone may scroll the key rows; keep the focused key on screen
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  // MathLive pulls focus back to the line for a moment after the line loses it
  function focusKeyboardItemSoon(el) {
    setTimeout(() => focusKeyboardItem(el), 150);
  }
  function pressKeyboardItem(el) {
    const kb = window.mathVirtualKeyboard;
    // While a PDF is open, type into the PDF answer. Never fall back to the hidden typed line.
    let field = pdfOpen()
      ? focusedPdfAnswer()
      : (active && active.tagName === 'MATH-FIELD' ? active : lastLine());
    const pos = field && typeof field.position === 'number' ? field.position : null;
    const label = keyLabel(el);
    // Layer tabs switch the visible keys. The current tab is already selected.
    if (el.classList.contains('layer-switch') || el.classList.contains('selected')) {
      const layer = el.getAttribute('data-layer');
      if (layer && el.classList.contains('layer-switch')) kb.currentLayer = layer;
      setTimeout(() => {
        prepareMathKeyboard();
        const again = keyboardItems().find(item => keyLabel(item) === label) || keyboardItems()[0];
        if (again) focusKeyboardItemSoon(again);
        announce(label + ' keys');
      }, 0);
      return;
    }
    // The math line has to be focused for the symbol to land at the cursor
    if (field) {
      field.focus();
      if (pos !== null) field.position = pos;
    }
    const commandAttr = el.getAttribute('data-command');
    let command = null;
    if (commandAttr) {
      try { command = JSON.parse(commandAttr); } catch (e) { command = null; }
    } else if (el.id && kb.getKeycap) {
      const cap = kb.getKeycap(el.id);
      // Shift changes the next key instead of typing a symbol
      if (cap && /(^|\s)shift($|\s)/.test(cap.class || el.className)) {
        kb.isShifted = !kb.isShifted;
        announce(kb.isShifted ? 'Shift on' : 'Shift off');
        focusKeyboardItemSoon(el);
        return;
      }
      if (cap) command = keyCommand(cap);
    }
    // A PDF with no answer selected gets a new one for this symbol
    if (command && !field && pdfOpen()) field = window.pdfApi?.addAnswer?.();
    // Send the command to the math line. The keyboard ignores commands after a key takes focus.
    if (command && field) field.executeCommand(command);
    // Speak the key and the math now on the line
    const spoken = field ? spokenMath(field) : '';
    announce(spoken ? label + '. ' + spoken : label);
    // Stay on the key so the next symbol can be chosen without leaving the keyboard
    setTimeout(() => {
      prepareMathKeyboard();
      const again = (el.isConnected && keyboardItems().includes(el)) ? el : keyboardItems().find(item => keyLabel(item) === label);
      if (again) focusKeyboardItemSoon(again);
    }, 0);
  }
  function onKeyboardKey(e) {
    const item = e.target.closest?.('.MLK__keycap, .layer-switch, .left > .selected, .action');
    if (!item) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); moveKeyboardFocus(item, 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); moveKeyboardFocus(item, -1); }
    else if (e.key === 'Home') { e.preventDefault(); moveKeyboardFocus(keyboardItems()[0], 0); }
    else if (e.key === 'End') { e.preventDefault(); const items = keyboardItems(); moveKeyboardFocus(items[items.length - 1], 0); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pressKeyboardItem(item); }
    else if (e.key === 'Tab' && e.shiftKey) {
      // Leave the keys and return to the line being edited
      e.preventDefault();
      active?.focus();
    }
  }

  // Escape closes the math keyboard even if focus is not on a key.
  // Take the key before MathLive does. It would also switch the line to LaTeX, where Tab cannot leave the line.
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !window.mathVirtualKeyboard?.visible) return;
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault();
    e.stopPropagation();
    hideMathKeyboard();
    active?.focus();
    announce('Math keyboard closed');
  }, true);

  // While the math keyboard is open, Tab from a math line goes to its keys
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.shiftKey || !window.mathVirtualKeyboard?.visible) return;
    const path = e.composedPath?.() || [];
    const field = path.find(node => node?.tagName === 'MATH-FIELD');
    if (!field) return;
    const first = keyboardItems()[0];
    if (!first) return;
    e.preventDefault();
    active = field;
    focusKeyboardItemSoon(first);
  }, true);
  function watchMathKeyboard() {
    const root = mathKeyboard();
    if (!root) return;
    if (!root.dataset.nlrKeys) {
      root.dataset.nlrKeys = '1';
      root.addEventListener('keydown', onKeyboardKey);
    }
    if (!keyboardWatch) {
      keyboardWatch = new MutationObserver(() => prepareMathKeyboard());
      keyboardWatch.observe(root, { childList: true, subtree: true });
    }
  }

  // Copy every line as LaTeX text. While a PDF is open, copy that PDF's answers instead of the hidden typed sheet.
  document.getElementById('copyBtn').addEventListener('click', async () => {
    const copied = document.body.classList.contains('pdf-open')
      ? [...document.querySelectorAll('#pdfPages math-field')].map(f => f.value).join('\n')
      : text();
    try { await navigator.clipboard.writeText(copied); alert('Copied'); }
    catch (e) { alert('Could not copy'); }
  });

  // Empty this worksheet (Undo can bring it back). On a PDF, clear that PDF's answers and graphs.
  document.getElementById('clearBtn').addEventListener('click', () => {
    if (!confirm('Clear the whole page? Undo can bring it back.')) return;
    flush();
    if (document.body.classList.contains('pdf-open')) {
      window.pdfApi?.clear?.();
      save();
      return;
    }
    sheet.replaceChildren();
    graphs = [];
    showGraphs();
    active = null;
    go(addLine(null));
    save();
  });

      // Saved worksheets, undo and redo. Email lives in email.js.
      const STORE = KEY + '-sheets';
      // Everything on the current worksheet, as plain data
      const snapshot = () => ({ lines: lines().map(f => f.value), graphs: readGraphs().slice() });
      // PDF answers use their own undo stacks so worksheet Undo stays separate
      let pdfPast = [], pdfFuture = [], pdfNow = '';
      document.addEventListener('nlr-pdf-opened', () => {
        flush();
        pdfPast = []; pdfFuture = [];
        pdfNow = JSON.stringify(window.pdfApi.snapshot());
      });
      document.addEventListener('nlr-pdf-closed', () => {
        past = []; future = [];
        now = JSON.stringify(snapshot());
        persist();
      });
      document.addEventListener('nlr-pdf-opened', () => {
        // The header stays on screen. Show the PDF worksheet name, not the hidden typed title.
        const heading = document.getElementById('docTitle');
        const hash = window.pdfApi?.currentHash?.() || '';
        window.pdfFiles?.read?.(hash).then(rec => {
          if (!window.pdfApi?.isOpen?.()) return;
          if (document.activeElement !== heading) heading.value = pdfTitle(rec && rec.name);
        }).catch(() => {});
      });
      document.addEventListener('nlr-pdf-changed', () => {
        // The PDF save already wrote the answers. Only schedule the Undo step,
        // so this event does not save the PDF again and loop.
        if (restoring) return;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => { saveTimer = null; commit(); }, 400);
      });
      const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let db = null;
      let rawSheets = null;
      let unreadable = false;
      // A blocked browser store should not stop the worksheet from opening
      try { rawSheets = localStorage.getItem(STORE); }
      catch (e) { unreadable = true; }
      try { db = rawSheets ? JSON.parse(rawSheets) : null; }
      catch (e) { unreadable = true; db = null; }
      // Keep a damaged copy, then open the previous good save when there is one
      if (unreadable || (rawSheets && !sheetsAreValid(db))) {
        try { localStorage.setItem(STORE + '-damaged', rawSheets); } catch (err) {}
        db = null;
        try {
          const previous = JSON.parse(localStorage.getItem(STORE + '-previous'));
          if (sheetsAreValid(previous)) db = previous;
        } catch (err) {}
        alert(db
          ? 'Your saved worksheets were damaged. The previous good copy was opened.'
          : 'Your saved worksheets could not be read. A copy was kept in this browser.');
      }
      // If the open worksheet id is missing, open the first saved worksheet instead of starting over
      if (sheetsAreValid(db) && !db.list[db.current]) db.current = Object.keys(db.list)[0];
      let past = [], future = [], now, warned = false;

      // Write all worksheets to browser storage, then show the current name in
      // the tab and the title box. The title box is left alone while it is
      // being typed, so the cursor does not jump.
      function persist() {
        // While a PDF is open, the tab and title box belong to that PDF, not the hidden typed worksheet
        if (!window.pdfApi?.isOpen?.()) {
          setSheetTabTitle(db.list[db.current].title);
          const heading = document.getElementById('docTitle');
          if (document.activeElement !== heading) heading.value = db.list[db.current].title;
        }
        try {
          // Keep the last readable copy so a later damaged save can be rolled back.
          // A failed copy must not stop the current worksheet from saving.
          try {
            const previous = localStorage.getItem(STORE);
            if (previous && previous !== JSON.stringify(db) && sheetsAreValid(JSON.parse(previous))) {
              localStorage.setItem(STORE + '-previous', previous);
            }
          } catch (err) {}
          const text = JSON.stringify(db);
          localStorage.setItem(STORE, text);
          // Read the save back. A write that did not stick is treated as a failed save.
          if (localStorage.getItem(STORE) !== text) throw new Error('save mismatch');
          localStorage.setItem(KEY + '-saved-at', new Date().toISOString());
          showSaveStatus();
        }
        catch (e) {
          const line = document.getElementById('saveStatus');
          if (line) line.textContent = 'This browser could not save your work.';
          if (!warned) alert('This browser could not save your work. Save a PDF before closing.');
          warned = true;
        }
      }

      // Tell the Worksheets window when this browser last saved
      function showSaveStatus() {
        const line = document.getElementById('saveStatus');
        if (!line) return;
        let when = '';
        try { when = localStorage.getItem(KEY + '-saved-at') || ''; } catch (err) {}
        const date = when ? new Date(when) : null;
        line.textContent = date && !Number.isNaN(date.getTime())
          ? 'Last saved in this browser: ' + date.toLocaleString()
          : 'Not saved in this browser yet.';
      }

      // Rebuild the page from saved data
      function apply(state) {
        restoring = true;
        try {
          sheet.replaceChildren();
          active = null;
          (state.lines.length ? state.lines : ['']).forEach(v => addLine(sheet.lastElementChild, v));
          // A graph that cannot be drawn is left out, so the rest of the worksheet still opens
          const savedGraphs = Array.isArray(state.graphs) ? state.graphs : [];
          graphs = savedGraphs.filter(g => { try { drawGraph(g); return true; } catch (err) { return false; } });
          showGraphs();
          refreshLineLabels();
          go(lastLine());
        } finally {
          restoring = false;
          clearTimeout(saveTimer);       // loading is not an edit
          saveTimer = null;
        }
      }

      // Copy what is on the page into the current worksheet
      function keep() {
        Object.assign(db.list[db.current], snapshot());
        persist();
      }

      // Write the current page now, without recording an Undo step.
      // Undo still waits for the pause in save(), so typing is not one step per key.
      persistNow = () => {
        if (restoring) return;
        if (window.pdfApi?.isOpen()) {
          window.pdfApi.save();
          return;
        }
        if (!db) return;
        keep();
      };

      commit = () => {
        if (window.pdfApi?.isOpen()) {
          const next = JSON.stringify(window.pdfApi.snapshot());
          if (next === pdfNow) return;
          pdfPast.push(pdfNow);
          if (pdfPast.length > 100) pdfPast.shift();
          pdfFuture = [];
          pdfNow = next;
          window.pdfApi.save();
          return;
        }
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

      // Undo and Redo: move one snapshot between the two stacks.
      // Look up the stacks after flush(), because finishing a waiting save
      // replaces the Redo list. Using the old list would drop Redo after a quick Undo.
      function step(word) {
        flush();
        if (window.pdfApi?.isOpen()) {
          const src = word === 'undo' ? pdfPast : pdfFuture;
          const dst = word === 'undo' ? pdfFuture : pdfPast;
          if (!src.length) { announce('Nothing to ' + word); return; }
          dst.push(pdfNow);
          pdfNow = src.pop();
          window.pdfApi.apply(JSON.parse(pdfNow));
          announce(word + ' done');
          return;
        }
        const from = word === 'undo' ? past : future;
        const to = word === 'undo' ? future : past;
        if (!from.length) { announce('Nothing to ' + word); return; }
        to.push(now);
        now = from.pop();
        apply(JSON.parse(now));
        keep();
        announce(word + ' done');
      }
      document.getElementById('undoBtn').addEventListener('click', () => step('undo'));
      document.getElementById('redoBtn').addEventListener('click', () => step('redo'));
      // Save as soon as the page is hidden or closed. Mobile browsers may
      // freeze timers after hide, so the 400ms Undo pause cannot be the only save.
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) saveIfLeaving();
      });
      window.addEventListener('pagehide', saveIfLeaving);
      window.addEventListener('beforeunload', saveIfLeaving);

      if (sheetsAreValid(db) && db.list[db.current]) open(db.current);
      else {                                 // first run: keep the work already on the page
        const id = newId();
        db = { current: id, list: { [id]: { title: 'Worksheet 1', ...snapshot() } } };
        now = JSON.stringify(snapshot());
        persist();
      }

      document.getElementById('docTitle').addEventListener('input', async e => {
        // Renaming the open PDF must not rename the hidden typed worksheet
        if (window.pdfApi?.isOpen?.()) {
          const hash = window.pdfApi.currentHash?.() || '';
          try {
            const rec = await window.pdfFiles?.read?.(hash);
            if (rec && rec.bytes) await window.pdfFiles.save(hash, e.target.value || rec.name, rec.bytes);
          } catch (err) {}
          window.pdfApi?.refreshSavedPdfs?.();
          return;
        }
        db.list[db.current].title = e.target.value;
        persist();
      });

      const pick = document.getElementById('sheetPick');
      const title = document.getElementById('sheetName');
      // PDF worksheets share the Open worksheet list. Their values are pdf: plus the file hash.
      const PDF_SHEET = 'pdf:';
      const pdfSheetId = hash => PDF_SHEET + hash;
      const pdfHashOf = id => String(id || '').startsWith(PDF_SHEET) ? String(id).slice(PDF_SHEET.length) : '';
      const pdfTitle = name => String(name || 'PDF worksheet').replace(/\.pdf$/i, '') || 'PDF worksheet';
      // Stored PDFs, or an empty list when this browser cannot read them
      async function storedPdfs() {
        if (!window.pdfFiles) return [];
        try { return await window.pdfFiles.list(); } catch (e) { return []; }
      }
      // Fill the dropdown in the Worksheets window, including PDFs
      async function listSheets() {
        const files = await storedPdfs();
        const options = Object.entries(db.list).map(([id, d]) => new Option(d.title, id));
        files.forEach(rec => {
          if (!rec || !rec.hash) return;
          options.push(new Option(pdfTitle(rec.name) + ' (PDF)', pdfSheetId(rec.hash)));
        });
        pick.replaceChildren(...options);
        const openHash = window.pdfApi?.isOpen?.() ? (window.pdfApi.currentHash?.() || '') : '';
        if (openHash && [...pick.options].some(opt => opt.value === pdfSheetId(openHash))) {
          pick.value = pdfSheetId(openHash);
          const rec = files.find(item => item.hash === openHash);
          title.value = pdfTitle(rec && rec.name);
        } else {
          pick.value = db.current;
          title.value = db.list[db.current].title;
        }
      }
      // Store a new worksheet and return its id
      function addSheet(name, state) {
        const id = newId();
        db.list[id] = { title: name, lines: state.lines, graphs: state.graphs };
        return id;
      }
      document.getElementById('sheetsBtn').addEventListener('click', async () => {
        flush();
        await listSheets();
        showSaveStatus();
        // Saved PDFs are listed so one can be opened again without the file picker
        window.pdfApi?.refreshSavedPdfs?.();
        document.getElementById('sheetBox').showModal();
        announce(document.getElementById('saveStatus').textContent);
      });
      pick.addEventListener('change', async () => {
        flush();
        const hash = pdfHashOf(pick.value);
        if (hash) {
          // Opening a PDF worksheet keeps the typed worksheets, and keeps this PDF's answers
          try {
            if (window.pdfApi?.currentHash?.() !== hash) await window.pdfApi.openStored(hash);
          } catch (e) {
            alert('Could not open that PDF');
          }
          await listSheets();
          return;
        }
        // Leaving a PDF saves its answers first, so switching worksheets does not lose that work
        if (window.pdfApi?.isOpen?.()) window.pdfApi.close();
        open(pick.value);
        await listSheets();
      });
      title.addEventListener('input', async () => {
        const hash = pdfHashOf(pick.value);
        if (hash) {
          // Rename the PDF worksheet in this browser. The typed worksheets stay as they are.
          if (pick.selectedOptions[0]) pick.selectedOptions[0].textContent = title.value + ' (PDF)';
          try {
            const rec = await window.pdfFiles?.read?.(hash);
            if (rec && rec.bytes) await window.pdfFiles.save(hash, title.value || rec.name, rec.bytes);
          } catch (e) {}
          window.pdfApi?.refreshSavedPdfs?.();
          return;
        }
        db.list[db.current].title = title.value;
        pick.selectedOptions[0].textContent = title.value;
        persist();
      });
      document.getElementById('newSheet').addEventListener('click', async () => {
        flush();
        if (window.pdfApi?.isOpen?.()) window.pdfApi.close();
        open(addSheet('Worksheet ' + (Object.keys(db.list).length + 1), { lines: [''], graphs: [] }));
        await listSheets();
      });
      // Delete after confirming; there is always at least one typed worksheet
      document.getElementById('deleteSheet').addEventListener('click', async () => {
        const hash = pdfHashOf(pick.value);
        if (hash) {
          if (!confirm('Delete "' + (title.value || 'this PDF') + '"? This cannot be undone.')) return;
          flush();
          if (window.pdfApi?.isOpen?.() && window.pdfApi.currentHash?.() === hash) window.pdfApi.close();
          try { await window.pdfFiles?.remove?.(hash); } catch (e) {}
          try { localStorage.removeItem(KEY + '-pdf:' + hash); } catch (e) {}
          open(db.current);
          await listSheets();
          window.pdfApi?.refreshSavedPdfs?.();
          return;
        }
        if (!confirm('Delete "' + db.list[db.current].title + '"? This cannot be undone.')) return;
        flush();
        delete db.list[db.current];
        open(Object.keys(db.list)[0] || addSheet('Worksheet 1', { lines: [''], graphs: [] }));
        await listSheets();
      });
      // Collect PDF answers stored under math-worksheet-pdf: keys, named by a hash of the file bytes.
      function readPdfStore() {
        const pdf = {};
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key || !key.startsWith(KEY + '-pdf:')) continue;
            try { pdf[key] = JSON.parse(localStorage.getItem(key)); } catch (e) {}
          }
        } catch (e) {}
        return pdf;
      }
      // Keep the PDF answers that still have a page, a place, and text
      function readablePdfBoxes(boxes) {
        if (!Array.isArray(boxes)) return null;
        return boxes.filter(box =>
          box && typeof box === 'object'
          && Number.isFinite(box.page) && Number.isFinite(box.x) && Number.isFinite(box.y)
          && (typeof box.value === 'string' || typeof box.value === 'number'))
          .map(box => ({ ...box, value: String(box.value) }));
      }
      // Keep PDF graphs that still have a page, a place, and an equation that can be drawn
      function readablePdfGraphs(graphs) {
        if (graphs == null) return [];
        if (!Array.isArray(graphs)) return null;
        return graphs.filter(g => {
          if (!g || typeof g !== 'object') return false;
          if (!Number.isFinite(g.page) || !Number.isFinite(g.x) || !Number.isFinite(g.y)) return false;
          try { drawGraph(g); return true; } catch (err) { return false; }
        }).map(g => {
          const kept = { page: g.page, x: g.x, y: g.y, eq: String(g.eq || ''), pts: String(g.pts || ''),
            join: !!g.join, dotted: !!g.dotted };
          if (g.shade === 'above' || g.shade === 'below') kept.shade = g.shade;
          if (typeof g.width === 'string' && /^\d+(\.\d+)?%$/.test(g.width)) kept.width = g.width;
          if (Array.isArray(g.view) && g.view.length === 4 && g.view.every(n => Number.isFinite(Number(n)))) {
            kept.view = g.view.map(Number);
          }
          // Geometry figures keep named points, drawings, measurements, and trig with the PDF
          if (typeof isGeo === 'function' && isGeo(g) && typeof cleanGeo === 'function') {
            kept.kind = 'geometry';
            kept.geo = cleanGeo(g.geo);
          }
          return kept;
        });
      }
      // Current backups store PDF work as { boxes, graphs }.
      // A list of answer boxes is still read so a PDF already saved in this browser can restore.
      function readablePdfWork(saved) {
        if (Array.isArray(saved)) {
          const boxes = readablePdfBoxes(saved);
          return boxes ? { boxes, graphs: [], skippedBoxes: saved.length - boxes.length, skippedGraphs: 0 } : null;
        }
        if (!saved || typeof saved !== 'object') return null;
        const boxes = readablePdfBoxes(saved.boxes);
        if (!boxes) return null;
        const graphs = readablePdfGraphs(saved.graphs);
        if (!graphs) return { boxes, graphs: [], skippedBoxes: saved.boxes.length - boxes.length, skippedGraphs: 1 };
        const rawGraphs = Array.isArray(saved.graphs) ? saved.graphs.length : 0;
        return { boxes, graphs, skippedBoxes: saved.boxes.length - boxes.length, skippedGraphs: rawGraphs - graphs.length };
      }

      // Read worksheets out of a backup. A bad worksheet or graph is skipped so the rest can be kept.
      function worksheetsFromBackup(data) {
        const skipped = { sheets: 0, graphs: 0, lines: 0 };
        if (!data || typeof data.list !== 'object' || Array.isArray(data.list)) return { found: [], skipped };
        const found = Object.values(data.list).flatMap(d => {
          if (!d || !Array.isArray(d.lines)) { skipped.sheets++; return []; }
          const graphs = Array.isArray(d.graphs) ? d.graphs : [];
          const kept = graphs.filter(g => { try { drawGraph(g); return true; } catch (err) { return false; } });
          skipped.graphs += graphs.length - kept.length;
          const lines = d.lines.flatMap(v => {
            if (typeof v === 'string') return [v];
            if (typeof v === 'number') return [String(v)];
            skipped.lines++;
            return [];
          });
          return [{ title: String(d.title ?? 'Worksheet'), lines: lines.length ? lines : [''], graphs: kept }];
        });
        return { found, skipped };
      }

      // Remember the browser values a restore is about to replace, so a failed write can be undone
      function snapshotStorage(keys) {
        const snap = {};
        keys.forEach(key => { snap[key] = localStorage.getItem(key); });
        return snap;
      }
      function putBackStorage(snap) {
        Object.entries(snap).forEach(([key, value]) => {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        });
      }

      // Collect the PDF files this browser has stored, as text a backup can hold
      async function readPdfFilesForBackup() {
        const pdfFiles = {};
        if (!window.pdfFiles) return pdfFiles;
        const rows = await window.pdfFiles.list();
        rows.forEach(rec => {
          if (!rec || !rec.hash || !rec.bytes) return;
          pdfFiles[rec.hash] = {
            name: rec.name || 'worksheet.pdf',
            bytes: bytesToBase64(rec.bytes)
          };
        });
        return pdfFiles;
      }

      // Download worksheets, PDF files and answers, shortcuts, and a few personal settings
      document.getElementById('backupBtn').addEventListener('click', async () => {
        const status = document.getElementById('backupStatus');
        try {
          flush();
          if (window.pdfApi?.isOpen()) window.pdfApi.save();
          let keys = {};
          try { keys = JSON.parse(localStorage.getItem(KEY + '-keys')) || {}; } catch (e) {}
          const prefs = {};
          ['nameIn', 'classIn', 'theme', 'prof'].forEach(id => {
            try { prefs[id] = localStorage.getItem(KEY + '-' + id) || ''; } catch (e) {}
          });
          let pdfOpen = '';
          try { pdfOpen = localStorage.getItem(KEY + '-pdf-open') || window.pdfApi?.currentHash?.() || ''; } catch (e) {}
          const data = {
            savedAt: new Date().toISOString(),
            current: db.current,
            list: db.list,
            keys,
            prefs,
            pdf: readPdfStore(),
            pdfFiles: await readPdfFilesForBackup(),
            pdfOpen
          };
          const packed = await packBackup(data);
          const text = JSON.stringify(packed);
          // Read the file back before download. A file this page just made should match its checksum.
          const checked = await readBackup(text);
          if (!checked.checksumOk || checked.checksum !== packed.checksum.value) {
            throw backupError('The backup could not be checked. Nothing was downloaded.');
          }
          const day = new Date().toISOString().slice(0, 10);
          const link = document.createElement('a');
          link.href = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
          link.download = 'worksheets-backup-' + day + '.nlr';
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 1000);
          const short = packed.checksum.value.slice(0, 8);
          if (status) status.textContent = 'Backup checked. Checksum starts with ' + short + '.';
          announce('Backup checked and downloaded');
        } catch (err) {
          const message = err && err.backup ? err.message : 'The backup could not be made.';
          if (status) status.textContent = message;
          alert(message);
        }
      });
      // Restoring adds worksheet copies and keeps every part of the file that can still be read.
      document.getElementById('restoreIn').addEventListener('change', async e => {
        const status = document.getElementById('backupStatus');
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        let before = null;
        let pdfBefore = null;
        try {
          if (file.size > BACKUP_MAX_BYTES) throw backupError('That backup file is too large to open.');
          const checked = await readBackup(await file.text());
          const data = checked.data;
          const { found, skipped } = worksheetsFromBackup(data);
          const pdfEntries = [];
          let skippedPdf = 0;
          let skippedPdfGraphs = 0;
          if (data.pdf && typeof data.pdf === 'object' && !Array.isArray(data.pdf)) {
            Object.entries(data.pdf).forEach(([key, saved]) => {
              if (!key.startsWith(KEY + '-pdf:')) return;
              const kept = readablePdfWork(saved);
              if (!kept) { skippedPdf++; return; }
              skippedPdf += kept.skippedBoxes;
              skippedPdfGraphs += kept.skippedGraphs;
              // Keep local PDF work when this file has no answers or graphs left that can be read
              if (kept.boxes.length || kept.graphs.length) {
                pdfEntries.push([key, { boxes: kept.boxes, graphs: kept.graphs }]);
              }
            });
          } else if (data.pdf != null) skippedPdf++;

          // PDF files are kept one by one. A damaged file is skipped even if another file is intact.
          const pdfFileRead = readablePdfFiles(data.pdfFiles);
          const restoredFiles = [];
          for (const item of pdfFileRead.kept) {
            const actual = await sha256Bytes(item.bytes);
            restoredFiles.push({ hash: actual, backupHash: item.hash, name: item.name, bytes: item.bytes });
            // If the stored name of the file drifted, keep the answers on the hash of the bytes
            if (item.hash !== actual) {
              const from = KEY + '-pdf:' + item.hash;
              const to = KEY + '-pdf:' + actual;
              const existing = pdfEntries.find(([key]) => key === from);
              if (existing && !pdfEntries.some(([key]) => key === to)) pdfEntries.push([to, existing[1]]);
            }
          }
          const skippedPdfFiles = pdfFileRead.skipped;

          // Keep shortcut names that are still text. Unreadable ones stay as they are saved here.
          let keys = null;
          let skippedKeys = 0;
          if (data.keys && typeof data.keys === 'object' && !Array.isArray(data.keys)) {
            keys = {};
            Object.entries(data.keys).forEach(([name, value]) => {
              if (typeof value === 'string') keys[name] = value;
              else skippedKeys++;
            });
          } else if (data.keys != null) skippedKeys++;

          const prefs = {};
          let skippedPrefs = 0;
          if (data.prefs && typeof data.prefs === 'object' && !Array.isArray(data.prefs)) {
            ['nameIn', 'classIn', 'theme', 'prof'].forEach(id => {
              if (data.prefs[id] == null) return;
              if (typeof data.prefs[id] === 'string') prefs[id] = data.prefs[id];
              else skippedPrefs++;
            });
          } else if (data.prefs != null) skippedPrefs++;

          const keptSomething = found.length || pdfEntries.length || restoredFiles.length || (keys && Object.keys(keys).length) || Object.keys(prefs).length;
          if (!keptSomething) throw backupError('Nothing in that backup could be read.');

          const note = checked.checksumOk ? 'Checksum matched. ' : (checked.notes.length ? checked.notes.join(' ') + ' ' : '');
          const skips = [];
          if (skipped.sheets) skips.push(skipped.sheets + ' worksheet(s)');
          if (skipped.graphs) skips.push(skipped.graphs + ' graph(s)');
          if (skipped.lines) skips.push(skipped.lines + ' line(s)');
          if (skippedPdf) skips.push(skippedPdf + ' PDF answer(s)');
          if (skippedPdfGraphs) skips.push(skippedPdfGraphs + ' PDF graph(s)');
          if (skippedPdfFiles) skips.push(skippedPdfFiles + ' PDF file(s)');
          if (skippedKeys) skips.push(skippedKeys + ' shortcut(s)');
          if (skippedPrefs) skips.push(skippedPrefs + ' setting(s)');
          const skipNote = skips.length ? ' These could not be read and will be skipped: ' + skips.join(', ') + '.' : '';
          const replaceNote = (keys && Object.keys(keys).length) || Object.keys(prefs).length
            ? ' Shortcuts and settings that can be read will replace the ones saved here.'
            : '';
          // Name only what this file holds. A damaged backup can have PDFs left but no worksheets.
          const holds = [];
          if (found.length) holds.push(found.length + ' worksheet(s)');
          if (restoredFiles.length) holds.push(restoredFiles.length + ' PDF file(s)');
          if (pdfEntries.length) holds.push('PDF answers and graphs');
          if (keys && Object.keys(keys).length) holds.push('shortcuts');
          if (Object.keys(prefs).length) holds.push('settings');
          const contents = holds.join(', ');
          if (!confirm(note + 'Restore ' + contents + '?' + skipNote
              + ' Current worksheets stay.' + replaceNote)) {
            if (status) status.textContent = 'Restore cancelled. Nothing was changed.';
            announce('Restore cancelled. Nothing was changed.');
            return;
          }

          const touch = [STORE, STORE + '-previous', KEY + '-saved-at', KEY + '-keys',
            KEY + '-nameIn', KEY + '-classIn', KEY + '-theme', KEY + '-prof',
            KEY + '-pdf-open',
            ...pdfEntries.map(([key]) => key)];
          before = snapshotStorage(touch);
          pdfBefore = [];
          found.forEach(d => addSheet(d.title + ' (restored)', d));
          persist();
          if (localStorage.getItem(STORE) !== JSON.stringify(db)) throw backupError('The restored worksheets could not be saved.');

          pdfEntries.forEach(([key, work]) => localStorage.setItem(key, JSON.stringify(work)));
          if (window.pdfFiles) {
            for (const item of restoredFiles) {
              pdfBefore.push({ hash: item.hash, prev: await window.pdfFiles.read(item.hash) });
              await window.pdfFiles.save(item.hash, item.name, item.bytes);
            }
          }
          if (window.pdfApi?.isOpen()) window.pdfApi.reload();
          if (keys && Object.keys(keys).length) {
            // Keep shortcuts already saved here, and replace only the names this file could read
            let currentKeys = {};
            try { currentKeys = JSON.parse(localStorage.getItem(KEY + '-keys')) || {}; } catch (err) {}
            localStorage.setItem(KEY + '-keys', JSON.stringify({ ...currentKeys, ...keys }));
            window.reloadShortcuts?.();
          }
          if (prefs.nameIn != null) {
            document.getElementById('nameIn').value = prefs.nameIn;
            localStorage.setItem(KEY + '-nameIn', prefs.nameIn);
          }
          if (prefs.classIn != null) {
            document.getElementById('classIn').value = prefs.classIn;
            localStorage.setItem(KEY + '-classIn', prefs.classIn);
          }
          if (prefs.prof != null) {
            document.getElementById('emailTo').value = prefs.prof;
            localStorage.setItem(KEY + '-prof', prefs.prof);
          }
          if (prefs.theme && THEMES[prefs.theme]) {
            useTheme(prefs.theme);
            setColor('page', THEMES[prefs.theme][0]);
            setColor('paper', THEMES[prefs.theme][1]);
            localStorage.setItem(KEY + '-theme', prefs.theme);
          }
          listSheets();
          window.pdfApi?.refreshSavedPdfs?.();
          let pdfNote = '';
          if (restoredFiles.length) {
            const prefer = typeof data.pdfOpen === 'string' ? data.pdfOpen : '';
            const openItem = restoredFiles.find(item => item.hash === prefer || item.backupHash === prefer) || restoredFiles[0];
            document.getElementById('sheetBox')?.close();
            try {
              await window.pdfApi.openStored(openItem.hash);
              pdfNote = ' The PDF file and its answers were restored and opened.';
              if (restoredFiles.length > 1) pdfNote += ' Other restored PDFs are listed in Worksheets.';
            } catch (openErr) {
              pdfNote = ' The PDF file was restored. Open it from Worksheets to see the answers.';
            }
          } else if (pdfEntries.length) {
            // Answers can still be kept when no PDF file in this backup could be read
            pdfNote = ' PDF answers were restored. Open the same PDF to see those answers.';
          }
          const done = note + 'Restored ' + contents + '.' + skipNote
            + (found.length ? ' Pick a worksheet from the list.' : '') + pdfNote;
          if (status) status.textContent = done;
          alert(done);
        } catch (err) {
          if (before) {
            try { putBackStorage(before); } catch (roll) {}
            try {
              if (window.pdfFiles && pdfBefore) {
                for (const item of pdfBefore) {
                  if (item.prev) await window.pdfFiles.save(item.hash, item.prev.name, item.prev.bytes);
                  else await window.pdfFiles.remove(item.hash);
                }
              }
            } catch (roll) {}
            try {
              const saved = JSON.parse(localStorage.getItem(STORE));
              if (sheetsAreValid(saved)) {
                db = saved;
                if (!db.list[db.current]) db.current = Object.keys(db.list)[0];
                open(db.current);
                listSheets();
              }
            } catch (roll) {}
            window.reloadShortcuts?.();
          }
          const message = err && err.backup ? err.message : 'That backup file could not be read.';
          if (status) status.textContent = message;
          alert(message);
        }
      });

  // Phone More list: Print / PDF and Email stay reachable without a long sideways swipe
  const moreBox = document.getElementById('moreBox');
  const moreList = document.getElementById('moreList');
  document.getElementById('moreBtn').addEventListener('click', () => {
    moreList.replaceChildren();
    // Buttons now sit inside writing and document groups, so look through the groups.
    // The label path below is leftover from an older toolbar. Current tools are buttons.
    [...document.querySelectorAll('.actions .tool')].forEach(src => {
      if (src.classList.contains('pdf-only') && !document.body.classList.contains('pdf-open')) return;
      // While a PDF is open, More keeps the same tools. New line and Clear act on the PDF.
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'tool';
      item.textContent = src.matches('label') ? src.childNodes[0].textContent.trim() : src.textContent.trim();
      item.addEventListener('click', () => {
        moreBox.close();
        const control = src.matches('label') ? src.querySelector('select, input') : src;
        control?.click();
        control?.focus();
      });
      moreList.append(item);
    });
    moreBox.showModal();
  });

  document.getElementById('printBtn').addEventListener('click', printPage);

  // Appearance holds theme and colors, so those controls are not in the toolbar
  document.getElementById('appearanceBtn').addEventListener('click', () => {
    document.getElementById('lookBox').showModal();
  });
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
  const icon = document.getElementById('themeIcon');
  if (icon) icon.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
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
  // Print uses the tab title as the file name, so show the worksheet name first.
  followSheetInTab();
});

// Used by the Print and Save as PDF buttons. The short wait lets the cursor disappear.
function printPage() {
  document.activeElement?.blur();
  window.mathVirtualKeyboard?.hide();
  setTimeout(() => window.print(), 100);
}
