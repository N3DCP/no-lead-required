// --- Backup files ---
// A backup is a JSON file. Version 2 wraps the worksheet data and stores a
// SHA-256 checksum of that data. The checksum says whether the file still
// matches what was downloaded. A damaged file is still opened, and restore
// keeps every part that can still be read, including a PDF file that is intact.
// The same SHA-256 also names saved PDF answers from the file bytes.
// Backups include those PDF files as well as the answers.
// JSON has no comment syntax, so each backup starts with a comment field.
// That text says the file is a No Lead Required backup and what the worksheet is.
// Restore of a complete file requires that comment. A cut-off file may lose it;
// salvage still keeps the readable parts.

const BACKUP_FORMAT = 'no-lead-required-backup';
const BACKUP_VERSION = 2;
// Readable note at the start of a downloaded backup. Restore checks this exact text.
const BACKUP_COMMENT = 'This file is a No Lead Required backup. No Lead Required is a worksheet for typing algebra and calculus instead of handwriting it.';
// Backups now carry PDF files, so the old 20 MB cap is too small.
// This still stops a huge file from freezing the page.
const BACKUP_MAX_BYTES = 200 * 1024 * 1024;

// JSON with object keys in a fixed order, so the same data always hashes the same way
function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  return '{' + Object.keys(value).sort().map(key =>
    JSON.stringify(key) + ':' + stableStringify(value[key])
  ).join(',') + '}';
}

// SHA-256 used when the browser will not hash for this page, such as some file:// copies
function sha256Fallback(bytes) {
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 4, bitLen >>> 0);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));

  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map(n => n.toString(16).padStart(8, '0')).join('');
}

// Hex form of a SHA-256 digest
function sha256HexFromDigest(digest) {
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Prefer the browser's hash. Some file:// copies block that, so fall back.
async function sha256Bytes(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (globalThis.crypto?.subtle) {
    try {
      return sha256HexFromDigest(await crypto.subtle.digest('SHA-256', bytes));
    } catch (err) {
      // Fall through to the copy that does not need Web Crypto
    }
  }
  return sha256Fallback(bytes);
}

// Hash text, used for backup checksums
async function sha256Hex(text) {
  return sha256Bytes(new TextEncoder().encode(text));
}

// Wrap worksheet data and attach a checksum of that data.
// The comment is outside data, so it does not change the checksum.
async function packBackup(data) {
  const checksum = await sha256Hex(stableStringify(data));
  return {
    comment: BACKUP_COMMENT,
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    checksum: { algorithm: 'SHA-256', value: checksum },
    data
  };
}

// Mark a restore error so a later catch can show this message instead of a generic failure.
function backupError(message) {
  const err = new Error(message);
  err.backup = true;
  return err;
}

// Keep the last complete value in a backup that was cut off, then close the open brackets
function closeTruncatedJson(text) {
  let inString = false;
  let escape = false;
  const stack = [];
  let expect = 'value';
  let lastGood = 0;
  let lastStack = [];
  const mark = end => { lastGood = end; lastStack = stack.slice(); };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') {
        inString = false;
        // A finished key is not safe yet. A finished value is.
        if (expect === 'value') { expect = 'comma'; mark(i + 1); }
        else expect = 'colon';
      }
      continue;
    }
    if (ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t') continue;
    if (ch === '"') { inString = true; continue; }
    if (ch === '{') { stack.push('{'); expect = 'key'; continue; }
    if (ch === '[') { stack.push('['); expect = 'value'; continue; }
    if (ch === '}' || ch === ']') {
      stack.pop();
      expect = 'comma';
      mark(i + 1);
      continue;
    }
    if (ch === ':') { expect = 'value'; continue; }
    if (ch === ',') {
      expect = stack.at(-1) === '{' ? 'key' : 'value';
      continue;
    }
    // Numbers and true, false, or null
    let end = i + 1;
    while (end < text.length && /[0-9eE+.\-a-z]/.test(text[end])) end++;
    expect = 'comma';
    mark(end);
    i = end - 1;
  }

  let out = text.slice(0, lastGood);
  while (lastStack.length) out += lastStack.pop() === '{' ? '}' : ']';
  return out;
}

// Read JSON, and if the file was cut off, keep the part that can still be closed
function parseBackupText(text) {
  try { return { value: JSON.parse(text), repaired: false }; }
  catch (err) {}
  try { return { value: JSON.parse(closeTruncatedJson(text)), repaired: true }; }
  catch (err) { return null; }
}

// Pull the worksheet data out of a parsed backup, including a newer or partial file.
// Current backups wrap that data. A file with no data wrapper is not restored.
function backupDataFrom(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  if (parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)) return parsed.data;
  return null;
}

// Current backups always write pdfFiles, even as an empty object when no PDF was stored.
function hasPdfFilesField(data) {
  return !!(data && Object.prototype.hasOwnProperty.call(data, 'pdfFiles'));
}

// Current backups start with the No Lead Required comment.
function hasBackupComment(parsed) {
  return !!(parsed && parsed.comment === BACKUP_COMMENT);
}

// Read a backup file. A bad checksum or a cut-off file is reported, and readable data is still returned.
async function readBackup(text) {
  if (typeof text !== 'string' || !text.trim()) throw backupError('That backup file is empty.');
  if (text.length > BACKUP_MAX_BYTES) throw backupError('That backup file is too large to open.');
  const parsedResult = parseBackupText(text);
  if (!parsedResult) throw backupError('That backup file could not be read.');
  const parsed = parsedResult.value;
  const data = backupDataFrom(parsed);
  if (!data) throw backupError('That backup file could not be read.');

  const notes = [];
  if (parsedResult.repaired) notes.push('The file was incomplete, so the part that could still be read was kept.');
  if (parsed.format === BACKUP_FORMAT && parsed.version !== BACKUP_VERSION) {
    notes.push('This backup was made by a different version. Readable parts were kept.');
  }
  // A complete file without pdfFiles is not the current format, so it is not restored.
  // A cut-off file may lose pdfFiles; salvage still keeps the readable parts.
  if (!hasPdfFilesField(data) && !parsedResult.repaired) {
    throw backupError('That backup file could not be read.');
  }
  // A complete file without the comment is not the current format, so it is not restored.
  // A cut-off file may lose the comment; salvage still keeps the readable parts.
  if (!hasBackupComment(parsed) && !parsedResult.repaired) {
    throw backupError('That backup file could not be read.');
  }

  const expected = parsed.checksum && typeof parsed.checksum.value === 'string'
    ? parsed.checksum.value.toLowerCase() : '';
  const checksum = await sha256Hex(stableStringify(data));
  let checksumOk = false;
  if (parsed.checksum?.algorithm === 'SHA-256' && /^[0-9a-f]{64}$/.test(expected) && checksum === expected && !parsedResult.repaired) {
    checksumOk = true;
  } else if (!/^[0-9a-f]{64}$/.test(expected)) {
    notes.push('This backup has no usable checksum.');
  } else {
    notes.push('The checksum did not match, so this file may be damaged.');
  }

  return { data, checksum, checksumOk, repaired: parsedResult.repaired, notes };
}

// Turn PDF bytes into text so they can sit in the JSON backup
function bytesToBase64(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let binary = '';
  const size = 0x2000;
  for (let i = 0; i < bytes.length; i += size) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + size));
  }
  return btoa(binary);
}

// Turn backup text back into PDF bytes. Bad text throws, and restore skips that file.
function base64ToBytes(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// A PDF file starts with %PDF. Anything else is not kept.
function looksLikePdf(bytes) {
  return bytes && bytes.length >= 5
    && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}

// Keep each PDF file that can still be read. A damaged file is skipped so the rest stay.
function readablePdfFiles(pdfFiles) {
  const kept = [];
  let skipped = 0;
  if (pdfFiles == null) return { kept, skipped };
  if (typeof pdfFiles !== 'object' || Array.isArray(pdfFiles)) return { kept, skipped: 1 };
  Object.entries(pdfFiles).forEach(([hash, entry]) => {
    try {
      const name = entry && typeof entry === 'object' && typeof entry.name === 'string' && entry.name
        ? entry.name
        : 'worksheet.pdf';
      // Current backups store each PDF as { name, bytes }. A bare string is not kept.
      const encoded = entry && typeof entry === 'object' && typeof entry.bytes === 'string' ? entry.bytes : '';
      if (!encoded) { skipped++; return; }
      const bytes = base64ToBytes(encoded);
      if (!looksLikePdf(bytes)) { skipped++; return; }
      kept.push({ hash: String(hash), name, bytes });
    } catch (err) {
      skipped++;
    }
  });
  return { kept, skipped };
}

// A saved worksheet list is usable only when every worksheet has a lines array.
// One bad worksheet makes the whole local save count as damaged.
function sheetsAreValid(db) {
  if (!db || typeof db !== 'object' || !db.list || typeof db.list !== 'object') return false;
  const ids = Object.keys(db.list);
  if (!ids.length) return false;
  return ids.every(id => {
    const sheet = db.list[id];
    return sheet && typeof sheet === 'object' && Array.isArray(sheet.lines);
  });
}
