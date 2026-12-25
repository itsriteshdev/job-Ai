import path from 'node:path';
import type { ResumeFileType } from '@prisma/client';
import mammoth from 'mammoth';
import { ApiError } from '../../utils/apiError';

const ALLOWED_MIME_TYPES: Record<ResumeFileType, string[]> = {
  PDF: ['application/pdf'],
  DOCX: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream', // Some browsers occasionally report generic MIME for .docx; magic bytes still verified!
  ],
};

const PDF_MAGIC = Buffer.from('%PDF-');
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export class OcrRequiredError extends Error {
  constructor(
    message = 'This PDF appears to be scanned or image-based with insufficient selectable text. OCR is required before AI extraction can run.'
  ) {
    super(message);
    this.name = 'OcrRequiredError';
  }
}

export function validateResumeFile(file: {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}, maxBytes: number): { fileType: ResumeFileType; extension: 'pdf' | 'docx'; normalizedMimeType: string } {
  if (!file || !file.buffer || file.size === 0) {
    throw ApiError.badRequest('Uploaded file is empty.', undefined, 'EMPTY_FILE');
  }

  if (file.size > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(0);
    throw ApiError.badRequest(
      `File exceeds the maximum allowed size of ${maxMb} MB.`,
      undefined,
      'FILE_TOO_LARGE'
    );
  }

  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === '.pdf') {
    if (!ALLOWED_MIME_TYPES.PDF.includes(file.mimetype)) {
      throw ApiError.badRequest(
        'Invalid MIME type for PDF upload.',
        undefined,
        'UNSUPPORTED_FILE_TYPE'
      );
    }
    if (file.buffer.length < 5 || !file.buffer.subarray(0, 5).equals(PDF_MAGIC)) {
      throw ApiError.badRequest(
        'Uploaded file content is not a valid PDF document.',
        undefined,
        'INVALID_FILE_SIGNATURE'
      );
    }
    return {
      fileType: 'PDF',
      extension: 'pdf',
      normalizedMimeType: 'application/pdf',
    };
  }

  if (ext === '.docx') {
    if (!ALLOWED_MIME_TYPES.DOCX.includes(file.mimetype)) {
      throw ApiError.badRequest(
        'Invalid MIME type for DOCX upload.',
        undefined,
        'UNSUPPORTED_FILE_TYPE'
      );
    }
    if (file.buffer.length < 4 || !file.buffer.subarray(0, 4).equals(ZIP_MAGIC)) {
      throw ApiError.badRequest(
        'Uploaded file content is not a valid DOCX document.',
        undefined,
        'INVALID_FILE_SIGNATURE'
      );
    }
    return {
      fileType: 'DOCX',
      extension: 'docx',
      normalizedMimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
  }

  throw ApiError.badRequest(
    'Unsupported file format. Only PDF and DOCX resumes are allowed.',
    undefined,
    'UNSUPPORTED_FILE_TYPE'
  );
}

export async function extractResumeText(
  buffer: Buffer,
  fileType: ResumeFileType
): Promise<{ text: string; characterCount: number }> {
  let rawText = '';

  if (fileType === 'PDF') {
    // Import the library entry directly to avoid pdf-parse's debug self-test in index.js
    const pdfParseModule = await import('pdf-parse/lib/pdf-parse.js');
    const pdfParseFn =
      typeof pdfParseModule === 'function'
        ? pdfParseModule
        : (pdfParseModule as unknown as { default: (buf: Buffer) => Promise<{ text: string }> }).default;
    const parsed = await pdfParseFn(buffer);
    rawText = (parsed.text ?? '').replace(/\r\n/g, '\n').trim();
  } else {
    const result = await mammoth.extractRawText({ buffer });
    rawText = (result.value ?? '').replace(/\r\n/g, '\n').trim();
  }

  // Collapse excessive blank lines while preserving section breaks
  const cleanedText = rawText.replace(/\n{3,}/g, '\n\n').trim();
  const alphanumericCount = (cleanedText.match(/[a-zA-Z0-9]/g) ?? []).length;

  // Detect scanned/image-only PDFs or unreadable empty documents
  if (cleanedText.length < 40 || alphanumericCount < 25) {
    if (fileType === 'PDF') {
      throw new OcrRequiredError();
    }
    throw ApiError.badRequest(
      'Unable to extract readable text from this DOCX file. Please ensure it contains selectable text.',
      undefined,
      'UNREADABLE_RESUME_TEXT'
    );
  }

  // Cap extremely long text sent to AI to avoid abuse/runaway tokens
  const MAX_EXTRACTION_CHARS = 30000;
  const finalText = cleanedText.slice(0, MAX_EXTRACTION_CHARS);

  return {
    text: finalText,
    characterCount: cleanedText.length,
  };
}
