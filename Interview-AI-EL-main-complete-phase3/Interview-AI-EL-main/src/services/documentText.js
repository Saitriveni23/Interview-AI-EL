/**
 * Resume / job-description document → plain text.
 *
 * One implementation shared by the server (multipart uploads) and the browser (offline
 * fallback), so a file reads the same way on both sides. No Node-only or DOM-only imports:
 * the two environment-specific pieces are injected by the caller.
 *
 *   inflateRaw(bytes)  -> Uint8Array   needed for DOCX (a zip). Node: zlib; browser: DecompressionStream.
 *   pdfToText(bytes)   -> string       needed for PDF. Node: pdf-parse. Not available in the browser.
 *
 * Supported: PDF (with selectable text), DOCX, RTF, TXT, MD (and other plain text).
 * Not supported, with a specific message rather than garbage: legacy .doc, scanned/image-only
 * PDFs (no OCR), password-protected PDFs, images.
 *
 * Nothing here ever invents content. If no real text can be read, an ExtractionError says why.
 */

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_TEXT_CHARS = 100_000;
export const MIN_WORDS = 30;
export const SUPPORTED_EXTENSIONS = ['pdf', 'docx', 'rtf', 'txt', 'md'];
export const SUPPORTED_LABEL = 'PDF, DOCX, RTF, TXT or MD';
const MAX_UNZIPPED_BYTES = 25 * 1024 * 1024; // zip-bomb guard

export class ExtractionError extends Error {
  /**
   * @param {string} code   stable machine-readable reason
   * @param {string} message  safe, actionable text for the UI
   * @param {number} [status] suggested HTTP status
   */
  constructor(code, message, status = 422) {
    super(message);
    this.name = 'ExtractionError';
    this.code = code;
    this.status = status;
  }
}

const startsWith = (bytes, sig) => sig.every((b, i) => bytes[i] === b);

const extensionOf = (name = '') => {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(String(name).trim());
  return m ? m[1].toLowerCase() : '';
};

/**
 * Decide the real format from the file's bytes first (the extension and MIME type can lie),
 * falling back to the extension for plain text.
 * @returns {'pdf'|'docx'|'rtf'|'doc'|'zip'|'image'|'text'|'unknown'}
 */
export function detectFormat({ name = '', bytes }) {
  const ext = extensionOf(name);
  if (bytes && bytes.length >= 5 && startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf'; // %PDF-
  if (bytes && bytes.length >= 4 && startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return ext === 'docx' || ext === 'dotx' || ext === '' ? 'docx' : 'zip';
  if (bytes && bytes.length >= 5 && startsWith(bytes, [0x7b, 0x5c, 0x72, 0x74, 0x66])) return 'rtf'; // {\rtf
  if (bytes && bytes.length >= 8 && startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return 'doc'; // OLE2: legacy .doc
  if (bytes && bytes.length >= 4 && (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47]) || startsWith(bytes, [0xff, 0xd8, 0xff]))) return 'image';
  if (['txt', 'md', 'markdown', 'text', 'csv', ''].includes(ext)) return 'text';
  if (['pdf', 'docx', 'rtf', 'doc'].includes(ext)) return 'unknown'; // claims a binary format but the bytes disagree
  return 'unknown';
}

// ---------------------------------------------------------------------------
// Plain text
// ---------------------------------------------------------------------------

function decodeText(bytes) {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  const bad = (utf8.match(/�/g) || []).length;
  if (bad > 0 && bad / Math.max(1, utf8.length) > 0.01) {
    try {
      return new TextDecoder('windows-1252').decode(bytes);
    } catch (_) { /* keep utf8 */ }
  }
  return utf8;
}

// ---------------------------------------------------------------------------
// DOCX (OOXML in a zip) — minimal reader, no dependencies
// ---------------------------------------------------------------------------

function readZipEntries(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new ExtractionError('DOCX_CORRUPT', 'This DOCX file looks damaged (its zip index could not be found). Re-save it from Word and try again.');
  const total = view.getUint16(eocd + 10, true);
  let pos = view.getUint32(eocd + 16, true);
  const entries = new Map();
  for (let n = 0; n < total; n += 1) {
    if (pos + 46 > bytes.length || view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    entries.set(name, { method, compSize, localOffset });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return { entries, view };
}

async function readZipEntry(bytes, zip, name, inflateRaw) {
  const entry = zip.entries.get(name);
  if (!entry) return null;
  const { view } = zip;
  const o = entry.localOffset;
  if (o + 30 > bytes.length || view.getUint32(o, true) !== 0x04034b50) {
    throw new ExtractionError('DOCX_CORRUPT', 'This DOCX file looks damaged. Re-save it from Word and try again.');
  }
  const start = o + 30 + view.getUint16(o + 26, true) + view.getUint16(o + 28, true);
  const data = bytes.subarray(start, start + entry.compSize);
  if (entry.method === 0) return data;
  if (entry.method !== 8) throw new ExtractionError('DOCX_UNSUPPORTED', 'This DOCX uses a compression method that is not supported. Re-save it from Word and try again.');
  if (typeof inflateRaw !== 'function') {
    throw new ExtractionError('DOCX_UNAVAILABLE', 'DOCX files cannot be read in this browser. Use the server upload, or paste the text instead.', 501);
  }
  try {
    return await inflateRaw(data, MAX_UNZIPPED_BYTES);
  } catch (err) {
    if (err instanceof ExtractionError) throw err;
    throw new ExtractionError('DOCX_CORRUPT', 'This DOCX file looks damaged or is unusually large. Re-save it from Word and try again.');
  }
}

const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodeXml = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    }
    return XML_ENTITIES[e.toLowerCase()] ?? '';
  });

function wordXmlToText(xml) {
  return decodeXml(
    xml
      .replace(/<w:tab\b[^>]*\/>/g, '\t')
      .replace(/<w:(?:br|cr)\b[^>]*\/>/g, '\n')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<\/w:tc>/g, '\t')
      .replace(/<\/w:tr>/g, '\n')
      .replace(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g, (_, t) => `\u0001${t}\u0002`)
      .replace(/<[^>]+>/g, '')
      .replace(/[\u0001\u0002]/g, '')
  );
}

async function docxToText(bytes, inflateRaw) {
  const zip = readZipEntries(bytes);
  const main = await readZipEntry(bytes, zip, 'word/document.xml', inflateRaw);
  if (!main) throw new ExtractionError('DOCX_INVALID', 'This file is a zip archive but not a Word document (word/document.xml is missing).');
  const parts = [wordXmlToText(new TextDecoder('utf-8').decode(main))];
  // Header/footer often hold the contact line on resumes.
  const extra = [...zip.entries.keys()].filter((n) => /^word\/(header|footer)\d*\.xml$/.test(n)).sort();
  const headerFooter = [];
  for (const name of extra) {
    const xml = await readZipEntry(bytes, zip, name, inflateRaw);
    if (xml) headerFooter.push(wordXmlToText(new TextDecoder('utf-8').decode(xml)).trim());
  }
  const hf = headerFooter.filter(Boolean).join('\n');
  return hf ? `${hf}\n${parts[0]}` : parts[0];
}

// ---------------------------------------------------------------------------
// RTF
// ---------------------------------------------------------------------------

// Destinations whose content is never visible text.
const RTF_SKIP_DESTINATIONS = new Set([
  'fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'header', 'headerl', 'headerr', 'headerf',
  'footer', 'footerl', 'footerr', 'footerf', 'themedata', 'colorschememapping', 'latentstyles',
  'datastore', 'listtable', 'listoverridetable', 'rsidtbl', 'generator', 'xmlnstbl', 'fldinst',
  'object', 'private', 'revtbl', 'filetbl', 'bkmkstart', 'bkmkend', 'shpinst', 'wgrffmtfilter'
]);

/** A small RTF reader: walks the control stream, skipping hidden destinations by group depth. */
function rtfToText(raw) {
  const out = [];
  const stack = []; // { skip, uc }
  let skip = false;
  let uc = 1; // chars to ignore after a \uN escape
  let skipChars = 0;
  let i = 0;
  const n = raw.length;
  let pendingDestination = false; // just saw "{" — a following "\*" or known word hides the group

  while (i < n) {
    const ch = raw[i];
    if (ch === '{') {
      stack.push({ skip, uc });
      pendingDestination = true;
      i += 1;
      continue;
    }
    if (ch === '}') {
      const prev = stack.pop();
      if (prev) { skip = prev.skip; uc = prev.uc; }
      pendingDestination = false;
      i += 1;
      continue;
    }
    if (ch === '\\') {
      const next = raw[i + 1];
      if (next === undefined) break;
      if (next === '\\' || next === '{' || next === '}') {
        if (!skip) { if (skipChars > 0) skipChars -= 1; else out.push(next); }
        i += 2;
        pendingDestination = false;
        continue;
      }
      if (next === '*') { // optional destination: ignore the whole group
        if (pendingDestination) skip = true;
        i += 2;
        continue;
      }
      if (next === "'") {
        const hex = raw.slice(i + 2, i + 4);
        if (!skip) { if (skipChars > 0) skipChars -= 1; else out.push(String.fromCharCode(parseInt(hex, 16) || 63)); }
        i += 4;
        pendingDestination = false;
        continue;
      }
      if (next === '~') { if (!skip) out.push(' '); i += 2; continue; }
      if (next === '-' || next === '_') { if (!skip && next === '_') out.push('-'); i += 2; continue; }
      const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(raw.slice(i, i + 40));
      if (!m) { i += 2; continue; }
      const word = m[1];
      const param = m[2] !== undefined ? parseInt(m[2], 10) : null;
      if (pendingDestination && RTF_SKIP_DESTINATIONS.has(word)) skip = true;
      pendingDestination = false;
      if (!skip) {
        if (word === 'par' || word === 'line' || word === 'sect' || word === 'page') out.push('\n');
        else if (word === 'tab' || word === 'cell') out.push('\t');
        else if (word === 'row') out.push('\n');
        else if (word === 'emdash') out.push('—');
        else if (word === 'endash') out.push('–');
        else if (word === 'bullet') out.push('•');
        else if (word === 'lquote' || word === 'rquote') out.push("'");
        else if (word === 'ldblquote' || word === 'rdblquote') out.push('"');
        else if (word === 'uc' && param !== null) uc = param;
        else if (word === 'u' && param !== null) {
          out.push(String.fromCharCode(param < 0 ? param + 65536 : param));
          skipChars = uc;
        }
      }
      i += m[0].length;
      continue;
    }
    if (ch === '\r' || ch === '\n') { i += 1; continue; } // raw line breaks carry no meaning in RTF
    if (!skip) { if (skipChars > 0) skipChars -= 1; else out.push(ch); }
    pendingDestination = false;
    i += 1;
  }
  return out.join('');
}

// ---------------------------------------------------------------------------
// Normalisation and checks
// ---------------------------------------------------------------------------

export function normalizeText(input) {
  return String(input ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/ /g, ' ')
    .replace(/[​‌‍⁠﻿]/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const countWords = (text) => (String(text ?? '').match(/\S+/g) || []).length;

/** Share of characters that are letters/digits/space/common punctuation: low = binary garbage. */
function readableRatio(text) {
  if (!text) return 0;
  const ok = (text.match(/[\p{L}\p{N}\s.,;:!?'"()@#%&+*/\\|\-_[\]{}<>=•·–—]/gu) || []).length;
  return ok / text.length;
}

/**
 * Throws an ExtractionError unless `text` is substantial, readable text.
 * @returns {{words:number, chars:number}}
 */
export function assertUsableText(text, { minWords = MIN_WORDS, what = 'file' } = {}) {
  const words = countWords(text);
  if (words === 0) throw new ExtractionError('EMPTY', `No text could be read from this ${what}. If it is a scan or an image, export a text-based PDF or paste the text instead.`);
  if (readableRatio(text) < 0.85) {
    throw new ExtractionError('NOT_TEXT', `The text read from this ${what} is not readable (it looks like binary data). Check that it is a ${SUPPORTED_LABEL} file, or paste the text instead.`);
  }
  if (words < minWords) {
    throw new ExtractionError('TOO_SHORT', `Only ${words} word${words === 1 ? '' : 's'} could be read from this ${what}, which is too little to analyse (at least ${minWords} are needed). Check the file, or paste the text instead.`);
  }
  return { words, chars: text.length };
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

/**
 * @param {{bytes:Uint8Array, name?:string, size?:number}} file
 * @param {{inflateRaw?:Function, pdfToText?:Function, minWords?:number, what?:string}} [env]
 * @returns {Promise<{text:string, format:string, words:number, chars:number, truncated:boolean, warnings:string[]}>}
 */
export async function extractDocumentText(file, env = {}) {
  const { bytes, name = '' } = file || {};
  const what = env.what || 'file';
  if (!bytes || bytes.length === 0) throw new ExtractionError('EMPTY_FILE', `This ${what} is empty (0 bytes). Choose another file.`, 400);
  if (bytes.length > MAX_FILE_BYTES) {
    throw new ExtractionError('TOO_LARGE', `This ${what} is ${(bytes.length / (1024 * 1024)).toFixed(1)} MB; the limit is ${MAX_FILE_BYTES / (1024 * 1024)} MB.`, 413);
  }

  const format = detectFormat({ name, bytes });
  const warnings = [];
  let raw;

  switch (format) {
    case 'pdf': {
      if (typeof env.pdfToText !== 'function') {
        throw new ExtractionError('PDF_UNAVAILABLE', 'PDF files can only be read by the server, which is not reachable. Start the server (npm run server), or paste the text instead.', 501);
      }
      try {
        raw = await env.pdfToText(bytes);
      } catch (err) {
        const msg = String(err?.message || err);
        if (/password|encrypt/i.test(msg)) throw new ExtractionError('PDF_ENCRYPTED', 'This PDF is password-protected. Remove the password and upload it again, or paste the text.');
        throw new ExtractionError('PDF_UNREADABLE', 'This PDF could not be read; it may be damaged. Re-export it, or paste the text instead.');
      }
      if (!String(raw || '').trim()) {
        throw new ExtractionError('PDF_NO_TEXT', 'This PDF has no selectable text (it looks like a scan or an image). Text recognition (OCR) is not supported: export a text-based PDF, or paste the text.');
      }
      break;
    }
    case 'docx':
      raw = await docxToText(bytes, env.inflateRaw);
      break;
    case 'rtf':
      raw = rtfToText(decodeText(bytes));
      break;
    case 'doc':
      throw new ExtractionError('DOC_LEGACY', 'Legacy .doc files are not supported. Save the file as DOCX or PDF (File → Save As) and upload that.');
    case 'image':
      throw new ExtractionError('IMAGE_UNSUPPORTED', 'Images cannot be read (text recognition is not supported). Upload a text-based PDF or DOCX, or paste the text.');
    case 'zip':
      throw new ExtractionError('ZIP_UNSUPPORTED', `Archives are not supported. Upload a ${SUPPORTED_LABEL} file.`);
    case 'text':
      raw = decodeText(bytes);
      break;
    default:
      throw new ExtractionError('UNSUPPORTED_TYPE', `This file type is not supported${name ? ` (${name})` : ''}. Upload a ${SUPPORTED_LABEL} file, or paste the text.`, 415);
  }

  let text = normalizeText(raw);
  const { words } = assertUsableText(text, { minWords: env.minWords ?? MIN_WORDS, what });
  let truncated = false;
  if (text.length > MAX_TEXT_CHARS) {
    text = text.slice(0, MAX_TEXT_CHARS);
    truncated = true;
    warnings.push(`The document is very long, so only the first ${MAX_TEXT_CHARS.toLocaleString()} characters are used.`);
  }
  return { text, format, words: truncated ? countWords(text) : words, chars: text.length, truncated, warnings };
}

// ---------------------------------------------------------------------------
// Environment adapters
// ---------------------------------------------------------------------------

/** Browser: inflate a raw-deflate stream with DecompressionStream (all current browsers). */
export async function browserInflateRaw(data, maxBytes = MAX_UNZIPPED_BYTES) {
  if (typeof DecompressionStream === 'undefined') {
    throw new ExtractionError('DOCX_UNAVAILABLE', 'This browser cannot read DOCX files. Use the server upload, or paste the text instead.', 501);
  }
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) throw new ExtractionError('DOCX_TOO_LARGE', 'This DOCX expands to an unusually large size and was not opened.');
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
