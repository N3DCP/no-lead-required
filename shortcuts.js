// --- Custom keyboard shortcuts, and a keyboard path to the math symbols ---
// To offer another symbol, add [name, LaTeX] below. #0 and #? mark the blanks.
(() => {
  const P = '\\placeholder{}';
  // Same symbols as the Algebra and Calculus keyboard, plus column work and long division
  const SYMBOLS = [
    ['Fraction', '\\frac{#@}{#?}'], ['Square root', '\\sqrt{#0}'], ['nth root', '\\sqrt[' + P + ']{#0}'],
    ['Power', '#@^{#?}'], ['Parentheses', '\\left(#0\\right)'], ['Absolute value', '\\left|#0\\right|'],
    ['x', 'x'], ['y', 'y'], ['=', '='],
    ['≤', '\\le'], ['≥', '\\ge'], ['≠', '\\neq'], ['±', '\\pm'], ['×', '\\times'], ['÷', '\\div'],
    ['⇒ implies', '\\implies'], ['Log with a base', '\\log_{#?}\\left(#?\\right)'], ['ln', '\\ln'],
    ['e', 'e'], ['π', '\\pi'], ['θ', '\\theta'], ['∞', '\\infty'],
    ['System of equations', '\\begin{cases}' + P + '\\\\ ' + P + '\\end{cases}'],
    ['Column addition', '\\begin{array}{r}' + P + '\\\\ \\underline{+\\quad' + P + '}\\\\ ' + P + '\\end{array}'],
    ['Column subtraction', '\\begin{array}{r}' + P + '\\\\ \\underline{-\\quad' + P + '}\\\\ ' + P + '\\end{array}'],
    ['Column multiplication', '\\begin{array}{r}' + P + '\\\\ \\underline{\\times\\quad' + P + '}\\\\ ' + P + '\\end{array}'],
    ['Long division', '\\begin{array}{r@{\\;}l}&' + P + '\\\\ ' + P + '\\big) &\\overline{' + P + '}'
      + ('\\\\ &\\underline{-' + P + '}\\\\ &' + P).repeat(2) + '\\end{array}'],
    ['Add row', 'addRow'],
    ['Integral', '\\int #0 \\, dx'], ['Definite integral', '\\int_{#?}^{#?} #? \\, dx'],
    ['Sum', '\\sum_{#?}^{#?} #?'], ['Limit', '\\lim_{#? \\to #?} #?'],
    ['d/dx', '\\frac{d}{dx} #0'], ['Partial derivative', '\\frac{\\partial}{\\partial x}'],
    ['Evaluate from a to b', '\\left.#?\\right|_{#?}^{#?}'],
    ['sin', '\\sin'], ['cos', '\\cos'], ['tan', '\\tan']
  ];
  // Built-in shortcuts. A custom shortcut for the same keys replaces one of these.
  const DEFAULTS = {
    'Alt+F': 'Fraction', 'Alt+R': 'Square root', 'Alt+P': 'Power', 'Alt+I': 'Integral',
    'Alt+N': '≠', 'Alt+L': '≤', 'Alt+G': '≥', 'Alt+S': 'Sum', 'Alt+D': 'd/dx'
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

  // Insert a symbol into the current math line or PDF answer box
  function insertNamed(name) {
    const field = (document.activeElement?.tagName === 'MATH-FIELD' ? document.activeElement : null)
      || (typeof active !== 'undefined' ? active : null);
    if (!field || field.tagName !== 'MATH-FIELD') return;
    const symbol = SYMBOLS.find(([label]) => label === name);
    if (!symbol) return;
    field.focus();
    // Long-division lines turn Add row into a full step through the wrappers in script.js and pdf-worksheet.js
    if (symbol[1] === 'addRow') field.executeCommand('addRowAfter');
    else field.insert(symbol[1], { focus: true, selectionMode: 'placeholder' });
    field.dispatchEvent(new Event('input', { bubbles: true }));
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
      opt.addEventListener('click', () => { chosen = i; insertNamed(name); symbolsBox.close(); });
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
      insertNamed(SYMBOLS[chosen][0]);
      symbolsBox.close();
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
    if (!comboIn.value) { alert('Click the first box and press the keys you want'); return; }
    binds[comboIn.value] = pick.value;
    comboIn.value = '';
    store();
  });

  // Run a shortcut while typing in any math line or PDF answer box
  window.addEventListener('keydown', e => {
    if (e.key === 'F2' && document.activeElement?.tagName === 'MATH-FIELD') {
      e.preventDefault();
      document.getElementById('symbolsBtn').click();
      return;
    }
    const field = document.activeElement;
    if (field?.tagName !== 'MATH-FIELD') return;
    const name = lookup(combo(e));
    if (!name) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    insertNamed(name);
  }, true);

  // After a backup restore, read the shortcuts again
  window.reloadShortcuts = () => {
    try { binds = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { binds = {}; }
    show();
  };
})();
