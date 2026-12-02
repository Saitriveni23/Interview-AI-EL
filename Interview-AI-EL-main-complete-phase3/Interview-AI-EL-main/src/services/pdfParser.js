/**
 * PDF text extraction (server only) using the `pdf-parse` dependency.
 *
 * Previously, when parsing failed this fell back to decoding the raw PDF bytes as UTF-8,
 * which produced binary garbage that was then analysed as if it were the resume. It now
 * throws, so the caller can show a real error instead.
 */

let cachedParser = null;

async function loadPdfParse() {
  if (!cachedParser) {
    const mod = await import('pdf-parse');
    cachedParser = mod.default || mod;
  }
  return cachedParser;
}

/**
 * @param {Buffer|Uint8Array} bytes
 * @returns {Promise<string>} the selectable text ('' for scans/images)
 * @throws if the file cannot be parsed (damaged, encrypted, …)
 */
export async function extractPdfText(bytes) {
  const pdfParse = await loadPdfParse();
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  const data = await pdfParse(buffer);
  return data.text || '';
}

/** Back-compat: strings are returned untouched; buffers are parsed as PDF. */
export async function parsePdfToText(fileBuffer) {
  if (typeof fileBuffer === 'string') return fileBuffer;
  return extractPdfText(fileBuffer);
}
