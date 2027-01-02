// --- Email the worksheet as a PDF ---
// A web page cannot put a file into a mailto: link, and this site has no mail server.
// Chrome, Edge, and Safari can hand the PDF to the user's own email app.
// Other browsers download the PDF and open a draft so the file can be attached.
(() => {
  const box = document.getElementById('emailBox');
  const to = document.getElementById('emailTo');
  const subject = document.getElementById('emailSubject');
  const mailWith = document.getElementById('mailWith');
  const mailWithRow = document.getElementById('mailWithRow');
  const hint = document.getElementById('emailHint');
  const status = document.getElementById('emailStatus');
  const sendBtn = document.getElementById('mailStep');
  const note = 'Hello,\n\nMy math work is attached as a PDF.\n\nThank you';
  let pdfFile = null;       // PDF prepared while the dialog is open
  let pdfJob = 0;           // ignores a PDF that finishes after the dialog was reopened
  let mathCss = '';

  // True when this browser can pass a PDF file to another app
  function canSharePdf(file) {
    try { return !!navigator.canShare?.({ files: [file] }); }
    catch (e) { return false; }
  }

  function setStatus(message) {
    status.textContent = message;
    if (message) announce(message);
  }

  // Remember the professor and the draft choice
  function remember() {
    try {
      localStorage.setItem(KEY + '-prof', to.value);
      localStorage.setItem(KEY + '-mail', mailWith.value);
    } catch (e) {}
  }

  // MathLive keeps its drawing CSS inside each math line. Copy it once so a
  // plain copy of the math can be drawn into the PDF.
  function loadMathCss() {
    if (mathCss) return mathCss;
    const root = document.querySelector('math-field')?.shadowRoot;
    if (!root) return '';
    for (const sheet of root.adoptedStyleSheets) {
      mathCss += [...sheet.cssRules].map(rule => rule.cssText).join('\n');
    }
    for (const style of root.querySelectorAll('style')) mathCss += style.textContent;
    return mathCss;
  }

  // Load the page-drawing library only when Email is used, so a normal
  // worksheet open does not pay for html2canvas.
  function loadDrawer() {
    if (window.html2canvas) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('vendor/html2canvas/html2canvas.min.js', location.href).href;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Could not load the PDF drawer'));
      document.head.appendChild(script);
    });
  }

  // Turn a math line into ordinary page content the PDF drawer can see.
  // The live math line draws inside a shadow tree, which a canvas copy misses.
  function staticMath(field) {
    const drawn = document.createElement('div');
    drawn.className = 'export-math';
    drawn.style.fontSize = getComputedStyle(field).fontSize;
    if (field.style.left || field.style.top) {
      drawn.style.position = 'absolute';
      drawn.style.left = field.style.left;
      drawn.style.top = field.style.top;
    }
    drawn.innerHTML = MathLive.convertLatexToMarkup(field.value || '');
    return drawn;
  }

  // Copy the visible work, swap each math line for static math, and hide prompts
  function exportCopy(source) {
    const copy = source.cloneNode(true);
    const originals = source.querySelectorAll('math-field');
    copy.querySelectorAll('math-field').forEach((field, i) => {
      const drawn = staticMath(originals[i] || field);
      field.replaceWith(drawn);
    });
    copy.querySelectorAll('input').forEach(input => {
      if (!input.value) input.placeholder = '';
    });
    copy.querySelectorAll('figure button, .graph-plot-hint, .graph-note, .graph-geo-name, .plot-cursor').forEach(el => el.remove());
    copy.querySelectorAll('figure.plotting, figure.drawing').forEach(fig => fig.classList.remove('plotting', 'drawing'));
    // A cloned canvas is blank. Copy the drawn PDF page onto it.
    const from = source.querySelectorAll('canvas');
    copy.querySelectorAll('canvas').forEach((canvas, i) => {
      canvas.width = from[i].width;
      canvas.height = from[i].height;
      canvas.getContext('2d').drawImage(from[i], 0, 0);
    });
    return copy;
  }

  // html2canvas cannot read color(srgb ...) or color-mix(). Chrome reports those
  // for the worksheet borders, and email then fails with "Could not make the PDF".
  function rgbFromCss(value) {
    const srgb = String(value || '').match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/i);
    if (srgb) {
      const r = Math.round(Number(srgb[1]) * 255);
      const g = Math.round(Number(srgb[2]) * 255);
      const b = Math.round(Number(srgb[3]) * 255);
      const a = srgb[4] == null ? 1 : Number(srgb[4]);
      return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + a + ')';
    }
    return value;
  }
  function flattenExportColors(root) {
    const props = ['color', 'backgroundColor', 'borderTopColor', 'borderRightColor',
      'borderBottomColor', 'borderLeftColor', 'outlineColor'];
    [root, ...root.querySelectorAll('*')].forEach(el => {
      const cs = getComputedStyle(el);
      props.forEach(prop => {
        const value = cs[prop];
        if (value && /color\(|color-mix\(/.test(value)) el.style[prop] = rgbFromCss(value);
      });
    });
  }

  // Draw one element to a canvas, on a white page
  async function draw(element) {
    return html2canvas(element, {
      backgroundColor: '#ffffff',
      scale: 2,
      logging: false,
      // Ask for CORS on images so a copied canvas can still be read
      useCORS: true
    });
  }

  // Cut a tall canvas into letter-shaped pages
  function slicePages(canvas) {
    const pageHeight = Math.round(canvas.width * 11 / 8.5);
    const pages = [];
    for (let top = 0; top < canvas.height; top += pageHeight) {
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = Math.min(pageHeight, canvas.height - top);
      const ctx = slice.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(canvas, 0, top, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
      pages.push(slice);
    }
    return pages.length ? pages : [canvas];
  }

  // Build the canvases for the worksheet, or for each open PDF page
  async function workCanvases() {
    await loadDrawer();
    await document.fonts.ready;
    const stage = document.createElement('div');
    stage.id = 'exportStage';
    const style = document.createElement('style');
    style.textContent = loadMathCss();
    document.head.appendChild(style);
    document.body.appendChild(stage);
    try {
      if (document.body.classList.contains('pdf-open')) {
        const pages = [];
        // Name, class, and date sit above the PDF, the same as on a typed worksheet
        const header = document.querySelector('.header-line');
        if (header) {
          const copy = exportCopy(header);
          copy.style.width = header.offsetWidth + 'px';
          stage.appendChild(copy);
          flattenExportColors(copy);
          pages.push(await draw(copy));
          copy.remove();
        }
        for (const page of document.querySelectorAll('#pdfPages .page')) {
          const copy = exportCopy(page);
          copy.style.width = page.offsetWidth + 'px';
          stage.appendChild(copy);
          flattenExportColors(copy);
          pages.push(await draw(copy));
          copy.remove();
        }
        return pages;
      }
      const paper = document.querySelector('.paper');
      const copy = exportCopy(paper);
      copy.style.width = paper.offsetWidth + 'px';
      stage.appendChild(copy);
      flattenExportColors(copy);
      const canvas = await draw(copy);
      return slicePages(canvas);
    } finally {
      stage.remove();
      style.remove();
    }
  }

  // Pack JPEG pages into a PDF file. No server is involved.
  function pdfFromCanvases(canvases) {
    const encoder = new TextEncoder();
    const chunks = [];
    const offsets = [0];
    let size = 0;
    const push = data => {
      const bytes = typeof data === 'string' ? encoder.encode(data) : data;
      chunks.push(bytes);
      size += bytes.length;
    };
    const startObj = () => { offsets.push(size); };

    const images = canvases.map(canvas => {
      const url = canvas.toDataURL('image/jpeg', 0.92);
      const raw = atob(url.split(',')[1]);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      // PDF points are 72 per inch. The canvas was drawn at 2x CSS pixels, about 96 per inch.
      return { bytes, w: canvas.width, h: canvas.height, pw: canvas.width * 72 / 192, ph: canvas.height * 72 / 192 };
    });

    push('%PDF-1.4\n');
    // Each page uses three PDF objects: the page, its drawing commands, and its image
    const pageIds = images.map((_, i) => 3 + i * 3);
    startObj();
    push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    startObj();
    push('2 0 obj\n<< /Type /Pages /Kids [' + pageIds.map(id => id + ' 0 R').join(' ') + '] /Count ' + images.length + ' >>\nendobj\n');
    images.forEach((image, i) => {
      const pageId = 3 + i * 3;
      const contentId = pageId + 1;
      const imageId = pageId + 2;
      const content = 'q ' + image.pw.toFixed(2) + ' 0 0 ' + image.ph.toFixed(2) + ' 0 0 cm /Im' + i + ' Do Q\n';
      startObj();
      push(pageId + ' 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + image.pw.toFixed(2) + ' ' + image.ph.toFixed(2) + '] /Contents ' + contentId + ' 0 R /Resources << /XObject << /Im' + i + ' ' + imageId + ' 0 R >> >> >>\nendobj\n');
      startObj();
      push(contentId + ' 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream\nendobj\n');
      startObj();
      push(imageId + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + image.w + ' /Height ' + image.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + image.bytes.length + ' >>\nstream\n');
      push(image.bytes);
      push('\nendstream\nendobj\n');
    });
    const xref = size;
    push('xref\n0 ' + (offsets.length) + '\n');
    push('0000000000 65535 f \n');
    for (let i = 1; i < offsets.length; i++) push(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    push('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(chunks, { type: 'application/pdf' });
  }

  function pdfName() {
    const named = document.getElementById('docTitle')?.value.trim();
    const base = named || document.title.replace(' - ' + SITE_NAME, '').trim() || 'worksheet';
    return base.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf';
  }

  // Make the PDF before the send click, so the browser still allows sharing
  async function preparePdf() {
    const job = ++pdfJob;
    pdfFile = null;
    sendBtn.disabled = true;
    sendBtn.textContent = 'Preparing PDF…';
    setStatus('');
    try {
      const canvases = await workCanvases();
      if (job !== pdfJob) return;
      pdfFile = new File([pdfFromCanvases(canvases)], pdfName(), { type: 'application/pdf' });
      const share = canSharePdf(pdfFile);
      // Sharing opens the device's own share sheet, so the draft-app menu is not needed
      mailWithRow.hidden = share;
      hint.textContent = share
        ? 'Your email app opens with this PDF attached. The professor address is copied so you can paste it.'
        : 'This browser cannot attach the PDF by itself. The PDF downloads, then your email draft opens.';
      sendBtn.disabled = false;
      sendBtn.removeAttribute('aria-disabled');
      sendBtn.textContent = share ? 'Email PDF' : 'Save PDF and open email';
      announce('The PDF is ready.');
    } catch (e) {
      console.error(e);
      if (job !== pdfJob) return;
      // Keep the button in the Tab order so a screen reader can reach the error
      sendBtn.disabled = false;
      sendBtn.setAttribute('aria-disabled', 'true');
      sendBtn.textContent = 'Could not make the PDF';
      setStatus('Could not make the PDF. Use Print / PDF instead.');
    }
  }

  function downloadPdf(file) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  // Open a draft in the user's own email. The PDF is not inside this draft.
  function openDraft() {
    const [who, su, body] = [to.value, subject.value, note].map(encodeURIComponent);
    const links = {
      gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${who}&su=${su}&body=${body}`,
      school: `https://outlook.office.com/mail/deeplink/compose?to=${who}&subject=${su}&body=${body}`,
      outlook: `https://outlook.live.com/mail/0/deeplink/compose?to=${who}&subject=${su}&body=${body}`
    };
    if (links[mailWith.value]) window.open(links[mailWith.value], '_blank', 'noopener');
    // encodeURIComponent turns @ into %40. Some mail apps need a real @ in a mailto link.
    else location.href = `mailto:${who.replace('%40', '@')}?subject=${su}&body=${body}`;
  }

  document.getElementById('emailBtn').addEventListener('click', () => {
    try {
      to.value = to.value || localStorage.getItem(KEY + '-prof') || '';
      mailWith.value = localStorage.getItem(KEY + '-mail') || 'app';
    } catch (e) {}
    const named = document.getElementById('docTitle')?.value.trim()
      || document.title.replace(' - ' + SITE_NAME, '');
    subject.value = named + ', ' + new Date().toLocaleDateString();
    box.showModal();
    to.focus();
    preparePdf();
  });

  sendBtn.addEventListener('click', async () => {
    if (sendBtn.getAttribute('aria-disabled') === 'true') return;
    if (!to.value || !to.checkValidity()) {
      setStatus("Enter your professor's email address.");
      to.focus();
      return;
    }
    if (!pdfFile) return;
    remember();
    const shareText = note + '\n\nTo: ' + to.value;
    if (canSharePdf(pdfFile)) {
      // Copy without waiting. Waiting first can cancel the click that sharing needs.
      navigator.clipboard?.writeText(to.value).catch(() => {});
      try {
        // Called from this click, after the PDF is already made
        await navigator.share({ files: [pdfFile], title: subject.value, text: shareText });
        setStatus('Choose your email app. The PDF is attached.');
      } catch (e) {
        if (e.name !== 'AbortError') setStatus('Sharing did not finish. The PDF was not sent.');
      }
      return;
    }
    downloadPdf(pdfFile);
    openDraft();
    setStatus('The PDF was saved. Attach it to the draft.');
  });
})();
