import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { AppError } from './AppError.js';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
]);

const MAX_REPORT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface StoredReportFile {
  key: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ReportStorageProvider {
  saveReport(params: {
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredReportFile>;
  readReport(key: string): Promise<Buffer>;
}

class LocalReportStorage implements ReportStorageProvider {
  private readonly baseDir: string;

  constructor(baseDir = path.resolve(process.cwd(), 'storage', 'reports')) {
    this.baseDir = baseDir;
  }

  private resolveSafePath(key: string): string {
    const safeKey = path.basename(key);
    const resolved = path.resolve(this.baseDir, safeKey);
    if (!resolved.startsWith(this.baseDir)) {
      throw new AppError('Invalid report storage key', 400, 'INVALID_FILE_KEY');
    }
    return resolved;
  }

  async saveReport(params: {
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredReportFile> {
    if (!ALLOWED_MIME_TYPES.has(params.mimeType)) {
      throw new AppError(
        'Unsupported file type. Allowed: PDF, PNG, JPEG',
        400,
        'UNSUPPORTED_FILE_TYPE',
      );
    }

    if (params.buffer.length === 0 || params.buffer.length > MAX_REPORT_SIZE_BYTES) {
      throw new AppError(
        'Report file size must be between 1 byte and 5 MB',
        400,
        'INVALID_FILE_SIZE',
      );
    }

    await fs.mkdir(this.baseDir, { recursive: true });
    const ext =
      params.mimeType === 'application/pdf'
        ? '.pdf'
        : params.mimeType === 'image/png'
          ? '.png'
          : '.jpg';
    const key = `${crypto.randomUUID()}${ext}`;
    const fullPath = this.resolveSafePath(key);
    await fs.writeFile(fullPath, params.buffer);

    return {
      key,
      fileName: path.basename(params.originalName).slice(0, 180) || `report${ext}`,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
    };
  }

  async readReport(key: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(key);
    try {
      return await fs.readFile(fullPath);
    } catch {
      throw new AppError('Report file not found', 404, 'REPORT_FILE_NOT_FOUND');
    }
  }
}

export const reportStorage: ReportStorageProvider = new LocalReportStorage();
