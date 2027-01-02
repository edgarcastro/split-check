import {ReceiptScan, ScanReceipt} from '../types';
import {prepareReceiptImage} from './prepareReceiptImage';

// The host page answers with these codes, except UNSUPPORTED_FORMAT
export const OCRErrorCode = {
  BAD_DOCUMENT: 'BAD_DOCUMENT',
  UNSUPPORTED_FORMAT: 'UNSUPPORTED_FORMAT',
  DAILY_LIMIT: 'DAILY_LIMIT',
  SERVICE_ERROR: 'SERVICE_ERROR',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR',
} as const;

export type OCRErrorCodeType = (typeof OCRErrorCode)[keyof typeof OCRErrorCode];

export interface OCRError {
  code: OCRErrorCodeType;
  retryable: boolean;
}

export function createOCRError(code: string): OCRError {
  const known = Object.values(OCRErrorCode).find((c) => c === code);
  return {
    code: known ?? OCRErrorCode.UNKNOWN_ERROR,
    retryable: known === OCRErrorCode.SERVICE_ERROR,
  };
}

/**
 * Shrink a receipt photo and scan it. Rejects with an OCRError.
 */
export async function processReceiptImage(
  file: File,
  scanReceipt: ScanReceipt,
): Promise<ReceiptScan> {
  let image: Blob;
  try {
    image = await prepareReceiptImage(file);
  } catch {
    // The browser can't decode it, e.g. HEIC outside Safari
    throw createOCRError(OCRErrorCode.UNSUPPORTED_FORMAT);
  }
  return scanReceipt(image);
}
