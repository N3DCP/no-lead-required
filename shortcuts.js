// --- Custom keyboard shortcuts, and a keyboard path to the math symbols ---
// To offer another symbol, add [name, LaTeX] below. #0 and #? mark the blanks.
(() => {
  const P = '\\placeholder{}';
  // Same symbols as the Algebra, Calculus, 123, abc, and Greek keyboard tabs
  const SYMBOLS = [
    ['Fraction', '\\frac{#@}{#?}'], ['Square root', '\\sqrt{#0}'], ['nth root', '\\sqrt[' + P + ']{#0}'],
    ['Power', '#@^{#?}'], ['Parentheses', '\\left(#0\\right)'], ['Absolute value', '\\left|#0\\right|'],
    ['x', 'x'], ['y', 'y'], ['n', 'n'], ['=', '='],
    ['≤', '\\le'], ['≥', '\\ge'], ['≠', '\\neq'], ['±', '\\pm'], ['×', '\\times'], ['÷', '\\div'],
    ['<', '<'], ['>', '>'], ['*', '\\cdot'],
    ['⇒ implies', '\\implies'], ['Log with a base', '\\log_{#?}\\left(#?\\right)'], ['ln', '\\ln'],
    ['e', 'e'], ['π', '\\pi'], ['θ', '\\theta'], ['∞', '\\infty'], ['i', '\\imaginaryI'],
    ['x squared', '#@^2'], ['Subscript', '#@_{#?}'], ['For all', '\\forall'],
    ['System of equations', '\\begin{cases}' + P + '\\\\ ' + P + '\\end{cases}'],
    ['Column addition', '\\begin{array}{r}' + P + '\\\\ \\underline{+\\quad' + P + '}\\\\ ' + P + '\\end{array}'],
    ['Column subtraction', '\\begin{array}{r}' + P + '\\\\ \\underline{-\\quad' + P + '}\\\\ ' + P + '\\end{array}'],
    ['Column multiplication', '\\begin{array}{r}' + P + '\\\\ \\underline{\\times\\quad' + P + '}\\\\ ' + P + '\\end{array}'],
    ['Long division', '\\begin{array}{r@{\\;}l}&' + P + '\\\\ ' + P + '\\big) &\\overline{' + P + '}'
      + ('\\\\ &\\underline{-' + P + '}\\\\ &' + P).repeat(2) + '\\end{array}'],
    ['Add row', 'addRow'],
    ['Integral', '\\int #0 \\, dx'], ['Definite integral', '\\int_{#?}^{#?} #? \\, dx'],
    ['Integral from 0 to infinity', '\\int^{\\infty}_{0}\\!#? \\, dx'],
    ['Sum', '\\sum_{#?}^{#?} #?'], ['Limit', '\\lim_{#? \\to #?} #?'],
    ['d/dx', '\\frac{d}{dx} #0'], ['Partial derivative', '\\frac{\\partial}{\\partial x}'],
    ['Evaluate from a to b', '\\left.#?\\right|_{#?}^{#?}'],
    ['sin', '\\sin'], ['cos', '\\cos'], ['tan', '\\tan'],
    ['α', '\\alpha'], ['β', '\\beta'], ['γ', '\\gamma'], ['δ', '\\delta'], ['ε', '\\epsilon'],
    ['ζ', '\\zeta'], ['η', '\\eta'], ['ι', '\\iota'], ['κ', '\\kappa'], ['λ', '\\lambda'],
    ['μ', '\\mu'], ['ν', '\\nu'], ['ξ', '\\xi'], ['ο', '\\omicron'], ['ρ', '\\rho'],
    ['σ', '\\sigma'], ['τ', '\\tau'], ['υ', '\\upsilon'], ['φ', '\\phi'], ['χ', '\\chi'],
    ['ψ', '\\psi'], ['ω', '\\omega'], ['ϕ', '\\varphi'], ['ς', '\\varsigma'], ['ϵ', '\\varepsilon'],
    ['ϑ', '\\vartheta'], ['ϰ', '\\varkappa'], ['ϖ', '\\varpi'], ['ϱ', '\\varrho']
  ];
  // Built-in shortcuts. A custom shortcut for the same keys replaces one of these.
  // Alt shortcuts match the earlier set. Ctrl+Alt shortcuts cover the rest of the math keyboard.
  const DEFAULTS = {
    'Alt+F': 'Fraction', 'Alt+R': 'Square root', 'Alt+P': 'Power', 'Alt+I': 'Integral',
    'Alt+N': '≠', 'Alt+L': '≤', 'Alt+G': '≥', 'Alt+S': 'Sum', 'Alt+D': 'd/dx',
    'Ctrl+Alt+N': 'nth root', 'Ctrl+Alt+O': 'Parentheses', 'Ctrl+Alt+A': 'Absolute value',
    'Ctrl+Alt+M': '±', 'Ctrl+Alt+J': '⇒ implies', 'Ctrl+Alt+B': 'Log with a base',
    'Ctrl+Alt+K': 'ln', 'Ctrl+Alt+E': 'System of equations',
    'Ctrl+Alt+1': 'Column addition', 'Ctrl+Alt+2': 'Column subtraction',
    'Ctrl+Alt+3': 'Column multiplication', 'Ctrl+Alt+4': 'Long division', 'Ctrl+Alt+5': 'Add row',
    'Ctrl+Alt+D': 'Definite integral', 'Ctrl+Alt+T': 'Limit', 'Ctrl+Alt+U': 'Partial derivative',
    'Ctrl+Alt+V': 'Evaluate from a to b', 'Ctrl+Alt+6': 'x squared', 'Ctrl+Alt+7': 'Subscript',
    'Ctrl+Alt+8': 'Integral from 0 to infinity', 'Ctrl+Alt+9': 'For all', 'Ctrl+Alt+0': 'i'
  };
  const STORE = KEY + '-keys';
  const box = document.getElementById('keysBox');
  const comboIn = document.getElementById('comboIn');
  const pick = document.getElementById('symbolPick');
  const list = document.getElementById('keyList');
  const symbolsBox = document.getElementById('symbolsBox');
  const symbolList = document.getElementById('symbolList');
  let binds = {};            // e.g. { "Alt+F": "Fraction" }; "" means a built-in shortcut was removed
  let chosen = 0;
  try { binds = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) {}

  // Name a key press such as "Ctrl+Alt+F". Keys needed for editing are left alone.
  function combo(e) {
    if (['Control', 'Alt', 'Shift', 'Meta', 'Enter', 'Tab', 'Escape', 'Backspace', 'Delete', ' '].includes(e.key)
        || e.key.startsWith('Arrow')) return '';
    const mods = (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.metaKey ? 'Meta+' : '');
    // with Alt or Ctrl held, use the physical key (Mac changes the character)
    const physical = /^(Key|Digit)(.)$/.exec(e.code);
    return mods + (mods ? (e.shiftKey ? 'Shift+' : '') + (physical ? physical[2] : e.key) : e.key);
  }

  // Custom binds win. An empty custom value turns a built-in shortcut off.
  function lookup(keys) {
    if (Object.prototype.hasOwnProperty.call(binds, keys)) return binds[keys];
    return DEFAULTS[keys] || '';
  }

  // True when typing belongs in a title, name, class, or dialog field.
  // A math box is contentEditable too, so it is not treated as one of those fields.
  function inTextEntry(el) {
    if (!el || el === document.body) return false;
    if (el.tagName === 'MATH-FIELD' || el.closest?.('math-field')) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  // The math line or PDF answer that should receive a symbol.
  // A focused math box wins. Otherwise use the selected box, unless a text field is focused.
  // A PDF with no answer selected has no target, so typing never changes an answer nobody chose.
  function mathTarget() {
    const focused = document.activeElement;
    if (focused?.tagName === 'MATH-FIELD') return focused;
    const host = focused?.closest?.('math-field');
    if (host) return host;
    if (inTextEntry(focused)) return null;
    if (document.querySelector('dialog[open]')) return null;
    if (document.body.classList.contains('pdf-open')) {
      // Typing on a page starts a new answer there, even if an answer on another page is still selected
      if (focused?.matches?.('.page canvas')) return null;
      return typeof active !== 'undefined' && active?.isConnected && active.closest?.('#pdfPages') ? active : null;
    }
    if (typeof active !== 'undefined' && active?.tagName === 'MATH-FIELD' && active.isConnected) return active;
    return typeof lastLine === 'function' ? lastLine() : null;
  }

  // True when a key press may start a new answer on the open PDF
  function canStartAnswer() {
    return document.body.classList.contains('pdf-open') && !!window.pdfApi?.addAnswer
      && !inTextEntry(document.activeElement) && !document.querySelector('dialog[open]');
  }

  // While a PDF is open with no answer selected, make one so a symbol has a place to land
  function ensureMathTarget() {
    return mathTarget() || (canStartAnswer() ? window.pdfApi.addAnswer() : null);
  }

  // Insert a symbol into the current math line or PDF answer box
  function insertNamed(name) {
    const field = ensureMathTarget();
    if (!field || field.tagName !== 'MATH-FIELD') return;
    const symbol = SYMBOLS.find(([label]) => label === name);
    if (!symbol) return;
    field.focus();
    // Long-division lines turn Add row into a full step through the wrappers in script.js and pdf-worksheet.js
    if (symbol[1] === 'addRow') field.executeCommand('addRowAfter');
    else field.insert(symbol[1], { focus: true, selectionMode: 'placeholder' });
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Type one character into the selected math box when focus is on a toolbar button
  function typeIntoMath(text) {
    const field = ensureMathTarget();
    if (!field) return false;
    field.focus();
    field.executeCommand(['typedText', text, { focus: true, feedback: true, simulateKeystroke: true }]);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  // List the current shortcuts with Remove buttons, including built-in ones
  function show() {
    const rows = { ...DEFAULTS, ...binds };
    list.replaceChildren(...Object.entries(rows).filter(([, name]) => name).map(([keys, name]) => {
      const item = document.createElement('li');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove shortcut ' + keys);
      remove.onclick = () => {
        if (DEFAULTS[keys] && !Object.prototype.hasOwnProperty.call(binds, keys)) binds[keys] = '';
        else delete binds[keys];
        store();
      };
      item.append(keys + ' → ' + name + (DEFAULTS[keys] === name && binds[keys] == null ? ' (built-in)' : '') + ' ', remove);
      return item;
    }));
  }
  // Save shortcuts and refresh the list
  function store() {
    try { localStorage.setItem(STORE, JSON.stringify(binds)); } catch (e) {}
    show();
  }

  // Fill the arrow-key symbol list
  function fillSymbols() {
    symbolList.replaceChildren(...SYMBOLS.map(([name], i) => {
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.setAttribute('role', 'option');
      opt.id = 'symbol-' + i;
      opt.textContent = name;
      // Close first, because nothing is typed into the page while a window is open
      opt.addEventListener('click', () => { chosen = i; symbolsBox.close(); insertNamed(name); });
      return opt;
    }));
    markChosen();
  }
  function markChosen() {
    [...symbolList.children].forEach((opt, i) => {
      opt.setAttribute('aria-selected', i === chosen ? 'true' : 'false');
      opt.tabIndex = -1;
    });
    const current = symbolList.children[chosen];
    if (current) {
      symbolList.setAttribute('aria-activedescendant', current.id);
      current.scrollIntoView({ block: 'nearest' });
    }
  }

  pick.append(...SYMBOLS.map(([name]) => new Option(name)));
  document.getElementById('keysBtn').addEventListener('click', () => { show(); box.showModal(); });
  document.getElementById('symbolsBtn').addEventListener('click', () => {
    chosen = 0;
    fillSymbols();
    symbolsBox.showModal();
    symbolList.focus();
  });
  // Arrow through the list, Enter inserts, without needing a mouse
  symbolList.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); chosen = Math.min(SYMBOLS.length - 1, chosen + 1); markChosen(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); chosen = Math.max(0, chosen - 1); markChosen(); }
    else if (e.key === 'Home') { e.preventDefault(); chosen = 0; markChosen(); }
    else if (e.key === 'End') { e.preventDefault(); chosen = SYMBOLS.length - 1; markChosen(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      symbolsBox.close();
      insertNamed(SYMBOLS[chosen][0]);
    }
  });
  // Record the keys pressed in the first box
  comboIn.addEventListener('keydown', e => {
    const keys = combo(e);
    if (!keys) return;        // lets Tab and Escape work as usual
    e.preventDefault();
    comboIn.value = keys;
  });
  document.getElementById('bindBtn').addEventListener('click', () => {
    if (!comboIn.value) {
      alert('Press the keys you want in the first box, then choose Add shortcut');
      comboIn.focus();
      return;
    }
    binds[comboIn.value] = pick.value;
    comboIn.value = '';
    store();
  });

  // Run a shortcut while typing in any math line or PDF answer box.
  // If a toolbar button is focused, still type into the selected math box.
  window.addEventListener('keydown', e => {
    const focusedMath = document.activeElement?.tagName === 'MATH-FIELD'
      || document.activeElement?.closest?.('math-field');
    if (e.key === 'F2' && (focusedMath || mathTarget() || canStartAnswer())) {
      e.preventDefault();
      mathTarget()?.focus();
      document.getElementById('symbolsBtn').click();
      return;
    }
    const name = lookup(combo(e));
    if (name) {
      if (!focusedMath && !mathTarget() && !canStartAnswer()) return;
      if (inTextEntry(document.activeElement) || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      insertNamed(name);
      return;
    }
    // Plain keys already go to a focused math box. Help only when focus is elsewhere.
    if (focusedMath || inTextEntry(document.activeElement) || document.querySelector('dialog[open]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const button = document.activeElement?.tagName === 'BUTTON';
    if (button && (e.key === 'Enter' || e.key === ' ')) return;
    // Space scrolls a focused PDF page, and Backspace removes a focused PDF graph
    if (e.key === ' ' && document.activeElement?.matches?.('.page canvas')) return;
    if (e.key === 'Backspace' && document.activeElement?.matches?.('.pdf-graph')) return;
    if (e.key === 'Backspace') {
      const field = mathTarget();
      if (!field) return;
      e.preventDefault();
      field.focus();
      field.executeCommand('deleteBackward');
      return;
    }
    if (e.key.length === 1 && typeIntoMath(e.key)) e.preventDefault();
  }, true);

  // After a backup restore, read the shortcuts again
  window.reloadShortcuts = () => {
    try { binds = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { binds = {}; }
    show();
  };
})();
