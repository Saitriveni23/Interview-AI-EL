/**
 * Browser-side entry point for turning a chosen file into text.
 *
 * 1. Cheap checks first (empty, too large, obviously unsupported) so the user gets an answer
 *    immediately without uploading anything.
 * 2. The server reads the file (/api/resume/extract-text) — the only place PDFs can be read.
 * 3. If the server cannot be reached, DOCX / RTF / TXT / MD are still read in the browser with
 *    the same shared code. PDFs cannot be, and the message says so.
 *
 * Returns { ok: true, text, format, words, warnings, via } or { ok: false, code, error }.
 * Never returns placeholder text.
 */
import {
  extractDocumentText,
  browserInflateRaw,
  ExtractionError,
  MAX_FILE_BYTES,
  SUPPORTED_EXTENSIONS,
  SUPPORTED_LABEL
} from './documentText.js';

export { SUPPORTED_LABEL };

export const ACCEPT_ATTRIBUTE = '.pdf,.docx,.rtf,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/rtf,text/plain,text/markdown';

const extOf = (name = '') => (/\.([A-Za-z0-9]{1,8})$/.exec(name)?.[1] || '').toLowerCase();

export function preflightCheck(file) {
  if (!file) return { ok: false, code: 'NO_FILE', error: 'No file was chosen.' };
  if (file.size === 0) return { ok: false, code: 'EMPTY_FILE', error: 'This file is empty (0 bytes). Choose another file.' };
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, code: 'TOO_LARGE', error: `This file is ${(file.size / (1024 * 1024)).toFixed(1)} MB; the limit is ${MAX_FILE_BYTES / (1024 * 1024)} MB.` };
  }
  const ext = extOf(file.name);
  if (ext === 'doc') {
    return { ok: false, code: 'DOC_LEGACY', error: 'Legacy .doc files are not supported. Save the file as DOCX or PDF (File → Save As) and upload that.' };
  }
  if (ext && !SUPPORTED_EXTENSIONS.includes(ext) && !['markdown', 'text', 'dotx'].includes(ext)) {
    return { ok: false, code: 'UNSUPPORTED_TYPE', error: `".${ext}" files are not supported. Upload a ${SUPPORTED_LABEL} file, or paste the text.` };
  }
  return { ok: true };
}

/**
 * @param {File} file
 * @param {{kind?:'resume'|'jd', signal?:AbortSignal, fetchImpl?:typeof fetch}} [options]
 */
export async function extractFile(file, { kind = 'resume', signal, fetchImpl } = {}) {
  const pre = preflightCheck(file);
  if (!pre.ok) return pre;

  const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
  let networkFailed = false;

  if (doFetch) {
    try {
      const body = new FormData();
      body.append('resumeFile', file);
      const res = await doFetch(`/api/resume/extract-text${kind === 'jd' ? '?kind=jd' : ''}`, { method: 'POST', body, signal });
      const isJson = (res.headers.get('content-type') || '').includes('application/json');
      if (isJson) {
        const data = await res.json();
        if (res.ok && data.success && typeof data.text === 'string') {
          return { ok: true, text: data.text, format: data.format, words: data.words, truncated: Boolean(data.truncated), warnings: data.warnings || [], via: 'server' };
        }
        return { ok: false, code: data.code || 'EXTRACTION_FAILED', error: data.error || 'The file could not be read.' };
      }
      // Not JSON (e.g. a dev proxy answering 404/502 because the API is not running).
      networkFailed = true;
    } catch (err) {
      if (err?.name === 'AbortError') return { ok: false, code: 'ABORTED', error: 'Cancelled.' };
      networkFailed = true;
    }
  } else {
    networkFailed = true;
  }

  if (networkFailed) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const out = await extractDocumentText(
        { bytes, name: file.name },
        { inflateRaw: browserInflateRaw, what: kind === 'jd' ? 'job description' : 'resume', minWords: kind === 'jd' ? 15 : undefined }
      );
      return {
        ok: true,
        text: out.text,
        format: out.format,
        words: out.words,
        truncated: out.truncated,
        warnings: [...out.warnings, 'The server could not be reached, so this file was read in your browser.'],
        via: 'browser'
      };
    } catch (err) {
      if (err instanceof ExtractionError) {
        if (err.code === 'PDF_UNAVAILABLE') {
          return { ok: false, code: 'SERVER_UNREACHABLE', error: 'The server could not be reached, and PDF files can only be read by the server. Start it with npm run server, or paste the text instead.' };
        }
        return { ok: false, code: err.code, error: err.message };
      }
      return { ok: false, code: 'EXTRACTION_FAILED', error: 'The file could not be read. Try another file, or paste the text instead.' };
    }
  }
  return { ok: false, code: 'EXTRACTION_FAILED', error: 'The file could not be read.' };
}
