import fs from 'fs';
import path from 'path';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';

export const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt', '.md']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'application/octet-stream',
]);

export function sanitizeFilename(originalName: string): string {
  const base = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base || `document_${Date.now()}.txt`;
}

export function validateUploadedFile(file: Express.Multer.File): { valid: boolean; error?: string; ext: string } {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      ext,
      error: 'Unsupported file type. Allowed formats: PDF, DOCX, TXT, MD.',
    };
  }
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return {
      valid: false,
      ext,
      error: `Invalid MIME type (${file.mimetype}).`,
    };
  }
  if (file.size === 0 || file.size > 10 * 1024 * 1024) {
    return {
      valid: false,
      ext,
      error: 'File size must be between 1 byte and 10 MB.',
    };
  }
  return { valid: true, ext };
}

export function resolveSafeUploadPath(filename: string): string {
  const safeName = `${Date.now()}_${sanitizeFilename(filename)}`;
  const resolved = path.resolve(UPLOAD_DIR, safeName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid upload path boundary.');
  }
  return resolved;
}

export async function extractTextFromFile(buffer: Buffer, ext: string): Promise<string> {
  if (ext === '.txt' || ext === '.md') {
    return buffer.toString('utf-8').trim();
  }

  if (ext === '.docx') {
    const result = await mammoth.extractRawText({ buffer });
    return (result.value || '').trim();
  }

  if (ext === '.pdf') {
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      const result = await parser.getText();
      return (result.text || '').trim();
    } finally {
      await parser.destroy();
    }
  }

  throw new Error('Unsupported document format.');
}
