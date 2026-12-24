// --- Saved PDF files ---
// PDF bytes are larger than worksheet text, so they live in IndexedDB.
// Answers stay in localStorage, keyed by a SHA-256 of those bytes.
// A backup reads these files back out. Restore writes them here again.

const PDF_DB = 'no-lead-required-pdfs';
const PDF_STORE_NAME = 'files';

// Open the PDF store, creating it the first time this browser needs it
function openPdfDb() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('This browser cannot store PDF files.'));
      return;
    }
    const req = indexedDB.open(PDF_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PDF_STORE_NAME)) db.createObjectStore(PDF_STORE_NAME);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Run one IndexedDB request and close the database when the transaction finishes
function pdfRequest(mode, work) {
  return openPdfDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE_NAME, mode);
    const req = work(tx.objectStore(PDF_STORE_NAME));
    let result;
    if (req) req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  }));
}

// Keep one opened PDF, named by the hash of its bytes
async function savePdfFile(hash, name, bytes) {
  const copy = bytes instanceof ArrayBuffer
    ? bytes.slice(0)
    : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  await pdfRequest('readwrite', store => store.put({
    hash,
    name: String(name || 'worksheet.pdf'),
    bytes: copy
  }, hash));
}

// One saved PDF, or undefined when this hash is not stored
async function readPdfFile(hash) {
  return pdfRequest('readonly', store => store.get(hash));
}

// Every PDF this browser has stored
async function listPdfFiles() {
  const rows = await pdfRequest('readonly', store => store.getAll());
  return Array.isArray(rows) ? rows : [];
}

// Drop one stored PDF. Used when a restore has to undo a write.
async function deletePdfFile(hash) {
  await pdfRequest('readwrite', store => store.delete(hash));
}

window.pdfFiles = {
  save: savePdfFile,
  read: readPdfFile,
  list: listPdfFiles,
  remove: deletePdfFile
};
