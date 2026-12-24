// --- Typing on top of a PDF worksheet ---
// Pages are drawn with PDF.js. Each answer is a <math-field> placed by
// percentage, so it stays put at any screen or print size.
// The PDF bytes are stored in IndexedDB. Answers stay in localStorage,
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

  // Current answer boxes, as plain data
  function snapshot() {
    return [...holder.querySelectorAll('math-field')].map(f => ({
      page: Number(f.parentNode.dataset.page), x: Number(f.dataset.x), y: Number(f.dataset.y), value: f.value
    }));
  }

  // Save the position and text of every answer box for this PDF
  function saveBoxes() {
    if (!storeKey) return;
    try { localStorage.setItem(storeKey, JSON.stringify(snapshot())); }
    catch (e) { announce('Could not save. Print to PDF before closing.'); }
    if (!loading) document.dispatchEvent(new Event('nlr-pdf-changed'));
  }

  // Position a box by percentage, kept inside the page
  function place(f, x, y) {
    f.dataset.x = Math.max(0, Math.min(90, x));
    f.dataset.y = Math.max(0, Math.min(97, y));
    f.style.left = f.dataset.x + '%';
    f.style.top = f.dataset.y + '%';
  }

  // Hidden worksheet lines can keep the math keyboard, so release them first
  function releaseSheetFields() {
    document.querySelectorAll('#sheet math-field').forEach(f => f.blur());
  }

  // Create an answer box; Alt+arrows move it
  function addBox(page, x, y, value = '') {
    const f = document.createElement('math-field');
    page.appendChild(f);
    f.mathVirtualKeyboardPolicy = matchMedia('(pointer: coarse)').matches ? 'auto' : 'manual';  // touch: open on tap. Load-time open or closed is set in script.js.
    f.mathModeSpace = '\\:';
    f.value = value;
    place(f, x, y);
    f.setAttribute('aria-label', 'Answer on page ' + page.dataset.page + '. Alt plus arrow keys moves it.');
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
      const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (e.altKey && move) {
        place(f, Number(f.dataset.x) + move[0], Number(f.dataset.y) + move[1]);
      } else if (e.key === 'Backspace' && f.value === '') {
        f.remove();
        announce('Answer box removed');
      } else return;
      e.preventDefault();
      e.stopPropagation();
      saveBoxes();
    }, { capture: true });
    return f;
  }

  // Put a saved list of answers back onto the open pages
  function applyBoxes(boxes) {
    loading = true;
    holder.querySelectorAll('math-field').forEach(f => f.remove());
    (boxes || []).forEach(b => holder.children[b.page - 1] && addBox(holder.children[b.page - 1], b.x, b.y, b.value));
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

  // Remember this PDF so a later backup can include the file, and so restore can reopen it
  async function rememberPdf(name, data) {
    if (!window.pdfFiles) return;
    try {
      const hash = await sha256Bytes(data);
      await window.pdfFiles.save(hash, name, data);
      try { localStorage.setItem(KEY + '-pdf-open', hash); } catch (e) {}
    } catch (e) {
      announce('The PDF opened, but this browser could not keep the file for backups.');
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

  // Draw each page, then bring back saved answers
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
    if (!document.body.classList.contains('pdf-open')) sheetTitle = document.title;
    document.title = file.name.replace(/\.pdf$/i, '') + ' - ' + SITE_NAME;
    document.body.classList.add('pdf-open');
    active = null;
    // Reopening the same file finds this hash. The bytes themselves are kept in IndexedDB.
    storeKey = answerKey;
    await rememberPdf(file.name || 'worksheet.pdf', data);
    refreshSavedPdfs();
    let saved = [];
    // Unreadable saved answers stay unused, and the PDF still opens.
    try { saved = JSON.parse(localStorage.getItem(storeKey)) || []; } catch (e) {}
    loading = true;
    saved.forEach(b => pages[b.page - 1] && addBox(pages[b.page - 1], b.x, b.y, b.value));
    loading = false;
    announce('PDF opened, ' + pages.length + (pages.length === 1 ? ' page' : ' pages'));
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

  // For keyboard users: add a box near the top of the page on screen
  document.getElementById('addBoxBtn').addEventListener('click', () => {
    const page = [...holder.children].find(p => p.getBoundingClientRect().bottom > 120) || holder.lastElementChild;
    go(addBox(page, 40, -page.getBoundingClientRect().top / page.clientHeight * 100 + 10));
    saveBoxes();
  });

  // Save the answers, then return to the typed worksheet. Switching worksheets uses this too.
  function closePdf() {
    if (!document.body.classList.contains('pdf-open')) return;
    saveBoxes();
    holder.replaceChildren();
    document.body.classList.remove('pdf-open');
    document.title = sheetTitle;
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

  // Used by Undo, Redo, backup and restore. Storage keys stay math-worksheet-pdf: plus the file hash.
  window.pdfApi = {
    isOpen: () => document.body.classList.contains('pdf-open'),
    snapshot,
    save: saveBoxes,
    apply: applyBoxes,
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
