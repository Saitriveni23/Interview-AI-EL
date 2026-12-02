/**
 * Server-side wiring for src/services/documentText.js: supplies zlib (DOCX) and pdf-parse (PDF).
 */
import zlib from 'node:zlib';
import { extractDocumentText, ExtractionError } from './documentText.js';
import { extractPdfText } from './pdfParser.js';

const nodeInflateRaw = (data, maxBytes) =>
  new Promise((resolve, reject) => {
    zlib.inflateRaw(Buffer.from(data), { maxOutputLength: maxBytes }, (err, out) => (err ? reject(err) : resolve(new Uint8Array(out))));
  });

/**
 * @param {{buffer:Buffer, originalname?:string}} upload  a multer memory-storage file
 * @param {{what?:string, minWords?:number}} [options]
 */
export async function extractUploadedDocument(upload, options = {}) {
  if (!upload?.buffer) throw new ExtractionError('NO_FILE', 'No file was received.', 400);
  return extractDocumentText(
    { bytes: new Uint8Array(upload.buffer.buffer, upload.buffer.byteOffset, upload.buffer.byteLength), name: upload.originalname || '' },
    { inflateRaw: nodeInflateRaw, pdfToText: extractPdfText, ...options }
  );
}

export { ExtractionError };
