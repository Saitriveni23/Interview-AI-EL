import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';

import { extractDocumentText, detectFormat, ExtractionError, MAX_FILE_BYTES } from '../src/services/documentText.js';

// ---- tiny fixtures built in memory (no binary files in the repo) -------------------------------

const RESUME_LINES = [
  'Jordan Example',
  'Senior Software Engineer with eight years of experience building web platforms.',
  'Built a Node.js and PostgreSQL billing service that handled 2 million requests per day.',
  'Led a team of four engineers migrating a monolith to Docker and Kubernetes.',
  'Reduced page load time by 40% by introducing Redis caching and code splitting in React.',
  'Skills: JavaScript, TypeScript, React, Node.js, PostgreSQL, Docker, AWS.'
];
const RESUME_TEXT = RESUME_LINES.join('\n');
const bytesOf = (s) => new Uint8Array(Buffer.from(s, 'utf8'));
const inflateRaw = async (data, max) => new Uint8Array(zlib.inflateRawSync(Buffer.from(data), { maxOutputLength: max }));

/** Builds a minimal but valid DOCX (zip with word/document.xml), deflate-compressed. */
function makeDocx(paragraphs) {
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
    + paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${esc(p)}</w:t></w:r></w:p>`).join('')
    + '</w:body></w:document>';
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'],
    ['word/document.xml', xml]
  ];
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of files) {
    const nameBuf = Buffer.from(name);
    const raw = Buffer.from(content);
    const comp = zlib.deflateRawSync(raw);
    const crc = zlib.crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10); local.writeUInt16LE(0x21, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, comp);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0, 8); cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(0, 12); cen.writeUInt16LE(0x21, 14); cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(raw.length, 24); cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += local.length + nameBuf.length + comp.length;
  }
  const cenBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cenBuf.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...chunks, cenBuf, end]));
}

const makeRtf = (lines) => `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Arial;}}{\\colortbl;\\red0\\green0\\blue0;}\\f0\\fs22 ${lines.map((l) => `${l}\\par`).join('\n')}}`;
const code = async (promise) => {
  try { await promise; } catch (e) { assert.ok(e instanceof ExtractionError, `expected ExtractionError, got ${e}`); return e.code; }
  assert.fail('expected the extraction to be rejected');
};

describe('Resume extraction (item 6): supported formats', () => {
  it('reads plain text and markdown unchanged', async () => {
    const r = await extractDocumentText({ bytes: bytesOf(RESUME_TEXT), name: 'cv.txt' });
    assert.equal(r.format, 'text');
    assert.match(r.text, /Node\.js and PostgreSQL billing service/);
    const md = await extractDocumentText({ bytes: bytesOf(RESUME_TEXT), name: 'cv.md' });
    assert.equal(md.format, 'text');
  });

  it('reads the real content of a DOCX', async () => {
    const r = await extractDocumentText({ bytes: makeDocx(RESUME_LINES), name: 'cv.docx' }, { inflateRaw });
    assert.equal(r.format, 'docx');
    for (const line of RESUME_LINES) assert.ok(r.text.includes(line), `missing: ${line}`);
  });

  it('reads RTF without leaking control words or font tables', async () => {
    const r = await extractDocumentText({ bytes: bytesOf(makeRtf(RESUME_LINES)), name: 'cv.rtf' });
    assert.equal(r.format, 'rtf');
    assert.ok(r.text.includes(RESUME_LINES[2]));
    assert.doesNotMatch(r.text, /\\par|\\fonttbl|\\rtf1|Arial/);
  });

  it('hands PDF bytes to the parser it is given and uses its text (parser injected here; pdf-parse runs on the server)', async () => {
    const r = await extractDocumentText({ bytes: bytesOf('%PDF-1.4 fake'), name: 'cv.pdf' }, { pdfToText: async () => RESUME_TEXT });
    assert.equal(r.format, 'pdf');
    assert.match(r.text, /Reduced page load time by 40%/);
  });
});

describe('Resume extraction (item 6): clear errors, never invented text', () => {
  it('rejects empty, too-short and oversized files with specific codes', async () => {
    assert.equal(await code(extractDocumentText({ bytes: new Uint8Array(0), name: 'a.txt' })), 'EMPTY_FILE');
    assert.equal(await code(extractDocumentText({ bytes: bytesOf('just a few words'), name: 'a.txt' })), 'TOO_SHORT');
    assert.equal(await code(extractDocumentText({ bytes: { length: MAX_FILE_BYTES + 1 }, name: 'a.txt' })), 'TOO_LARGE');
  });

  it('explains a scanned (image-only) PDF instead of returning nothing or placeholder text', async () => {
    assert.equal(await code(extractDocumentText({ bytes: bytesOf('%PDF-1.4'), name: 'scan.pdf' }, { pdfToText: async () => '   \n ' })), 'PDF_NO_TEXT');
  });

  it('explains a password-protected or damaged PDF', async () => {
    assert.equal(await code(extractDocumentText({ bytes: bytesOf('%PDF-1.4'), name: 'a.pdf' }, { pdfToText: async () => { throw new Error('Incorrect password'); } })), 'PDF_ENCRYPTED');
    assert.equal(await code(extractDocumentText({ bytes: bytesOf('%PDF-1.4'), name: 'a.pdf' }, { pdfToText: async () => { throw new Error('bad xref'); } })), 'PDF_UNREADABLE');
  });

  it('says so when no PDF parser is available', async () => {
    assert.equal(await code(extractDocumentText({ bytes: bytesOf('%PDF-1.4'), name: 'a.pdf' })), 'PDF_UNAVAILABLE');
  });

  it('rejects legacy .doc, images, archives and unknown types', async () => {
    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
    assert.equal(await code(extractDocumentText({ bytes: ole, name: 'old.doc' })), 'DOC_LEGACY');
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    assert.equal(await code(extractDocumentText({ bytes: png, name: 'scan.png' })), 'IMAGE_UNSUPPORTED');
    assert.equal(detectFormat({ name: 'x.exe', bytes: new Uint8Array([0, 1, 2, 3, 0, 1, 2, 3]) }), 'unknown');
  });

  it('refuses a corrupt DOCX with a specific message, not an empty result', async () => {
    const truncated = makeDocx(RESUME_LINES).slice(0, 120);
    assert.equal(await code(extractDocumentText({ bytes: truncated, name: 'cv.docx' }, { inflateRaw })), 'DOCX_CORRUPT');
  });
});
