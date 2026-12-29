// Tests for the backup helpers in backup.js. Run them from the repository folder: node --test
// The website does not load this file.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');

// backup.js is a classic script, so its functions become globals here the same way they do on the page
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'backup.js'), 'utf8'), { filename: 'backup.js' });

const PDF = Buffer.from('%PDF-1.4\nsmall test file');
const sample = () => ({
  current: 'a',
  list: { a: { title: 'Homework', lines: ['x^2', 'y=2x+1'], graphs: [] } },
  keys: {}, prefs: {}, pdf: {}, pdfFiles: {}
});

test('stableStringify ignores the order of object keys', () => {
  assert.equal(stableStringify({ b: 1, a: { d: [2, 1], c: null } }), stableStringify({ a: { c: null, d: [2, 1] }, b: 1 }));
  assert.notEqual(stableStringify([1, 2]), stableStringify([2, 1]));
});

test('sha256Fallback matches the standard hash, including around block edges', () => {
  for (const size of [0, 1, 55, 56, 63, 64, 65, 1000]) {
    const bytes = new Uint8Array(size).map((_, i) => i * 7);
    assert.equal(sha256Fallback(bytes), createHash('sha256').update(bytes).digest('hex'), size + ' bytes');
  }
});

test('a packed backup reads back with a matching checksum', async () => {
  const read = await readBackup(JSON.stringify(await packBackup(sample())));
  assert.equal(read.checksumOk, true);
  assert.equal(read.repaired, false);
  assert.deepEqual(read.notes, []);
  assert.deepEqual(read.data, sample());
});

test('a changed backup is reported and still read', async () => {
  const packed = await packBackup(sample());
  packed.data.list.a.lines[0] = 'x^3';
  const read = await readBackup(JSON.stringify(packed));
  assert.equal(read.checksumOk, false);
  assert.match(read.notes.join(' '), /checksum did not match/);
  assert.equal(read.data.list.a.lines[0], 'x^3');
});

test('a cut-off backup keeps the part before the cut', async () => {
  const text = JSON.stringify(await packBackup(sample()));
  const read = await readBackup(text.slice(0, text.indexOf('y=2x+1')));
  assert.equal(read.repaired, true);
  assert.equal(read.checksumOk, false);
  assert.match(read.notes.join(' '), /incomplete/);
  assert.deepEqual(read.data.list.a.lines, ['x^2']);
});

test('closeTruncatedJson always leaves JSON that can be parsed once a value is complete', () => {
  const text = '{"a":["x\\"}",{"b":-1.5e3}],"c":true,"d":"end"}';
  for (let cut = text.indexOf(',') + 1; cut <= text.length; cut++) {
    assert.doesNotThrow(() => JSON.parse(closeTruncatedJson(text.slice(0, cut))), 'cut at ' + cut);
  }
});

test('a file that is not a backup is refused', async () => {
  for (const text of ['', '   ', 'not json', '[]', '{"list":{}}']) {
    await assert.rejects(readBackup(text), err => err.backup === true, JSON.stringify(text));
  }
});

test('sheetsAreValid needs at least one worksheet, and lines in every one', () => {
  assert.equal(sheetsAreValid(sample()), true);
  for (const bad of [null, {}, { list: {} }, { list: { a: null } }, { list: { a: { title: 'No lines' } } },
    { list: { a: { lines: [] }, b: { lines: 'x' } } }]) {
    assert.equal(!!sheetsAreValid(bad), false, JSON.stringify(bad));
  }
});

test('looksLikePdf checks the start of the file', () => {
  assert.equal(looksLikePdf(PDF), true);
  assert.equal(looksLikePdf(Buffer.from('<!DOCTYPE html>')), false);
  assert.equal(!!looksLikePdf(Buffer.from('%PDF')), false);
});

test('readablePdfFiles keeps good files and counts the rest', () => {
  const { kept, skipped } = readablePdfFiles({
    good: { name: 'hw.pdf', bytes: bytesToBase64(PDF) },
    unnamed: { bytes: bytesToBase64(PDF) },
    notPdf: { name: 'x.pdf', bytes: bytesToBase64(Buffer.from('hello there')) },
    badText: { name: 'y.pdf', bytes: '***' },
    empty: null
  });
  assert.deepEqual(kept.map(item => [item.hash, item.name]), [['good', 'hw.pdf'], ['unnamed', 'worksheet.pdf']]);
  assert.deepEqual(Buffer.from(kept[0].bytes), PDF);
  assert.equal(skipped, 3);
});
