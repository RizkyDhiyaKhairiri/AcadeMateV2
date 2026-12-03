import JSZip from 'jszip';
import path from 'node:path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { chunkDocumentText } from '../src/lib/rag.ts';
import type { DocumentChunk } from '../src/types/academic.ts';
import { extractPdfTextWithGemini } from './gemini.ts';

export type SupportedExt = 'pdf' | 'docx' | 'pptx' | 'txt' | 'md';

const ALLOWED_EXTENSIONS = new Set<SupportedExt>(['pdf', 'docx', 'pptx', 'txt', 'md']);
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export function extractXmlTextNodes(xml: string, tagName: string): string {
  // Remove self-closing empty tags like <w:p/> or <a:p p14:paraId="..."/> before matching open/close pairs
  const selfClosingRegex = new RegExp(`<${tagName}(?:\\s[^>]*)?\\s*\\/>`, 'g');
  const cleanedXml = xml.replace(selfClosingRegex, '');
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'g');
  const lines: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleanedXml)) !== null) {
    const cleaned = decodeXmlEntities(
      match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    );
    if (cleaned) {
      lines.push(cleaned);
    }
  }
  return lines.join('\n');
}

export function sanitizeFileName(rawName: string): string {
  const normalized = rawName.replace(/\\/g, '/');
  const base = path.posix
    .basename(normalized)
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]+/g, '_')
    .replace(/^\.+/, '')
    .trim();
  return (base || 'dokumen_kuliah').slice(0, 180);
}

function verifyMagicBytes(ext: SupportedExt, buffer: Buffer): void {
  if (ext === 'pdf') {
    const header = buffer.subarray(0, 8).toString('ascii');
    if (!header.includes('%PDF-')) {
      throw new Error('Signature file PDF tidak valid (bukan berkas PDF asli).');
    }
    return;
  }

  if (ext === 'docx' || ext === 'pptx') {
    const isZip =
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      ((buffer[2] === 0x03 && buffer[3] === 0x04) || (buffer[2] === 0x05 && buffer[3] === 0x06));
    if (!isZip) {
      throw new Error(`Signature file .${ext.toUpperCase()} tidak valid (bukan arsip OOXML yang sah).`);
    }
    return;
  }

  // TXT / MD: reject files containing NUL bytes (binary disguised as text)
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  if (sample.includes(0x00)) {
    throw new Error('Berkas teks mengandung data biner yang tidak valid.');
  }
}

export function validateUploadedFile(
  originalName: string,
  sizeBytes: number,
  buffer?: Buffer
): { ext: SupportedExt; safeTitle: string; safeFileName: string } {
  const safeFileName = sanitizeFileName(originalName);
  const rawExt = path.extname(safeFileName).toLowerCase().replace('.', '');
  if (!ALLOWED_EXTENSIONS.has(rawExt as SupportedExt)) {
    throw new Error(
      `Format file ".${rawExt || 'unknown'}" tidak didukung. Gunakan PDF, DOCX, PPTX, TXT, atau MD.`
    );
  }
  if (sizeBytes <= 0) {
    throw new Error('File kosong dan tidak dapat diproses.');
  }
  if (sizeBytes > MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran file melebihi batas maksimum 15 MB.');
  }

  const ext = rawExt as SupportedExt;
  if (buffer) {
    verifyMagicBytes(ext, buffer);
  }

  const baseName = path.basename(safeFileName, path.extname(safeFileName)).trim() || 'Materi Kuliah';
  return {
    ext,
    safeTitle: baseName.slice(0, 140),
    safeFileName,
  };
}

async function extractPdfTextLocally(
  buffer: Buffer
): Promise<{ extractedText: string; pageCount: number }> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    verbosity: 0,
    useSystemFonts: true,
  });
  const pdfDoc = await loadingTask.promise;
  const pageBlocks: string[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';

      for (const item of textContent.items) {
        if (!('str' in item)) continue;
        const text = item.str;
        currentLine += text;
        if ('hasEOL' in item && item.hasEOL) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = '';
        } else if (text && !text.endsWith(' ')) {
          currentLine += ' ';
        }
      }
      if (currentLine.trim()) lines.push(currentLine.trim());

      const pageText = lines.join('\n').replace(/\s+\n/g, '\n').trim();
      if (pageText) {
        pageBlocks.push(`[Halaman ${pageNum}]\n${pageText}`);
      }
    }
    return {
      extractedText: pageBlocks.join('\n\n'),
      pageCount: Math.max(1, pdfDoc.numPages),
    };
  } finally {
    await loadingTask.destroy();
  }
}

export async function parseDocumentToChunks(
  documentId: string,
  title: string,
  ext: SupportedExt,
  buffer: Buffer,
  fileName: string
): Promise<{ chunks: DocumentChunk[]; pageCount: number }> {
  let rawText = '';
  let pageCount = 1;

  if (ext === 'txt' || ext === 'md') {
    rawText = buffer.toString('utf-8');
    pageCount = Math.max(1, Math.ceil(rawText.length / 2200));
  } else if (ext === 'docx') {
    const zip = await JSZip.loadAsync(buffer);
    const docFile = zip.file('word/document.xml');
    if (!docFile) {
      throw new Error('Struktur berkas DOCX tidak valid (word/document.xml tidak ditemukan).');
    }
    const xml = await docFile.async('string');
    const extracted = extractXmlTextNodes(xml, 'w:p');
    if (!extracted.trim()) {
      throw new Error('Tidak ada teks terbaca di dalam berkas DOCX.');
    }
    rawText = `[Bagian 1]\n${extracted}`;
    pageCount = Math.max(1, Math.ceil(extracted.length / 2000));
  } else if (ext === 'pptx') {
    const zip = await JSZip.loadAsync(buffer);
    const slidePaths = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => {
        const numA = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
        const numB = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
        return numA - numB;
      });

    if (slidePaths.length === 0) {
      throw new Error('Tidak ditemukan slide pada berkas PPTX.');
    }

    const slideBlocks: string[] = [];
    for (let i = 0; i < slidePaths.length; i++) {
      const xml = await zip.file(slidePaths[i])!.async('string');
      const slideText = extractXmlTextNodes(xml, 'a:p');
      if (slideText.trim()) {
        slideBlocks.push(`[Slide ${i + 1}]\n${slideText}`);
      }
    }

    if (slideBlocks.length === 0) {
      throw new Error('Slide PPTX tidak memiliki teks yang dapat diekstrak.');
    }
    rawText = slideBlocks.join('\n\n');
    pageCount = slidePaths.length;
  } else if (ext === 'pdf') {
    let localExtracted = '';
    let localPages = 1;
    try {
      const localRes = await extractPdfTextLocally(buffer);
      localExtracted = localRes.extractedText;
      localPages = localRes.pageCount;
    } catch {
      localExtracted = '';
    }

    if (localExtracted.trim().length > 0) {
      rawText = localExtracted;
      pageCount = localPages;
    } else {
      // Fallback to Gemini multimodal extraction only for scanned/image-only PDFs
      const base64Pdf = buffer.toString('base64');
      const pdfResult = await extractPdfTextWithGemini(base64Pdf, fileName);
      rawText = pdfResult.extractedText;
      pageCount = Math.max(localPages, pdfResult.pageEstimate);
    }
  }

  const chunks = chunkDocumentText(documentId, title, rawText, 900);
  if (chunks.length === 0) {
    throw new Error('Dokumen tidak menghasilkan segmen teks yang valid.');
  }

  return { chunks, pageCount };
}
