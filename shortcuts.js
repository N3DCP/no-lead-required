// --- Custom keyboard shortcuts ---
// To offer another symbol, add [name, LaTeX] below. #0 and #? mark the blanks.
(() => {
  const SYMBOLS = [
    ['Fraction', '\\frac{#@}{#?}'], ['Square root', '\\sqrt{#0}'], ['Power', '#@^{#?}'],
    ['Parentheses', '\\left(#0\\right)'], ['Absolute value', '\\left|#0\\right|'],
    ['≤', '\\le'], ['≥', '\\ge'], ['≠', '\\neq'], ['±', '\\pm'], ['×', '\\times'], ['÷', '\\div'],
    ['⇒ implies', '\\implies'], ['π', '\\pi'], ['θ', '\\theta'], ['∞', '\\infty'],
    ['Integral', '\\int #0 \\, dx'], ['Definite integral', '\\int_{#?}^{#?} #? \\, dx'],
    ['Sum', '\\sum_{#?}^{#?} #?'], ['Limit', '\\lim_{#? \\to #?} #?'],
    ['d/dx', '\\frac{d}{dx} #0'], ['Partial derivative', '\\frac{\\partial}{\\partial x}']
  ];
  const STORE = KEY + '-keys';
  const box = document.getElementById('keysBox');
  const comboIn = document.getElementById('comboIn');
  const pick = document.getElementById('symbolPick');
  const list = document.getElementById('keyList');
  let binds = {};            // e.g. { "Alt+F": "Fraction" }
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

  // List the current shortcuts with Remove buttons
  function show() {
    list.replaceChildren(...Object.entries(binds).map(([keys, name]) => {
      const item = document.createElement('li');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove shortcut ' + keys);
      remove.onclick = () => { delete binds[keys]; store(); };
      item.append(keys + ' → ' + name + ' ', remove);
      return item;
    }));
  }
  // Save shortcuts and refresh the list
  function store() {
    try { localStorage.setItem(STORE, JSON.stringify(binds)); } catch (e) {}
    show();
  }

  pick.append(...SYMBOLS.map(([name]) => new Option(name)));
  document.getElementById('keysBtn').addEventListener('click', () => { show(); box.showModal(); });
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
    const field = document.activeElement;
    if (field?.tagName !== 'MATH-FIELD') return;
    const symbol = SYMBOLS.find(([name]) => name === binds[combo(e)]);
    if (!symbol) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    field.insert(symbol[1], { focus: true, selectionMode: 'placeholder' });
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }, true);
})();
