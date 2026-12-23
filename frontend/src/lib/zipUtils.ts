'use client';

import type { DispatchDocuments, TransactionDocument } from '@backend/index';

/**
 * Compute standard IEEE 802.3 CRC-32 checksum for a byte array.
 */
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Decode a Base64 Data URL into raw bytes.
 */
function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return new Uint8Array(0);
  const meta = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  if (meta.includes(';base64')) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new TextEncoder().encode(decodeURIComponent(payload));
}

function sanitizeEntryName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'document';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = sanitizeEntryName(filename);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Download a single TransactionDocument from its Data URL.
 */
export function downloadSingleDocument(doc: TransactionDocument): void {
  if (!doc?.dataUrl) return;
  const bytes = dataUrlToUint8Array(doc.dataUrl);
  const ab = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([ab], {
    type: doc.mimeType || 'application/octet-stream',
  });
  triggerBlobDownload(blob, doc.name || 'document');
}

/**
 * Zero-dependency browser ZIP builder (STORE method, method=0).
 * Bundles all provided documents into one valid .zip archive and triggers download.
 */
export function downloadDocumentsAsZip(
  docs: { name: string; dataUrl: string }[],
  zipFileName: string
): void {
  const validDocs = docs.filter((d) => d && d.name && d.dataUrl);
  if (validDocs.length === 0) return;

  if (validDocs.length === 1) {
    const bytes = dataUrlToUint8Array(validDocs[0].dataUrl);
    const ab = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    triggerBlobDownload(new Blob([ab]), validDocs[0].name);
    return;
  }

  const encoder = new TextEncoder();
  const usedNames = new Map<string, number>();

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const doc of validDocs) {
    let baseName = sanitizeEntryName(doc.name);
    const seenCount = usedNames.get(baseName.toLowerCase()) || 0;
    usedNames.set(baseName.toLowerCase(), seenCount + 1);
    if (seenCount > 0) {
      const dotIdx = baseName.lastIndexOf('.');
      baseName =
        dotIdx > 0
          ? `${baseName.slice(0, dotIdx)}_${seenCount}${baseName.slice(dotIdx)}`
          : `${baseName}_${seenCount}`;
    }

    const nameBytes = encoder.encode(baseName);
    const dataBytes = dataUrlToUint8Array(doc.dataUrl);
    const checksum = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed to extract (2.0)
    lv.setUint16(6, 0x0800, true); // General purpose bit flag (UTF-8)
    lv.setUint16(8, 0, true); // Compression method (0 = STORE)
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5421, true); // Mod date
    lv.setUint32(14, checksum, true); // CRC-32
    lv.setUint32(18, size, true); // Compressed size
    lv.setUint32(22, size, true); // Uncompressed size
    lv.setUint16(26, nameBytes.length, true); // File name length
    lv.setUint16(28, 0, true); // Extra field length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader);
    localParts.push(dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed to extract
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // Compression method (STORE)
    cv.setUint16(12, 0, true); // Mod time
    cv.setUint16(14, 0x5421, true); // Mod date
    cv.setUint32(16, checksum, true); // CRC-32
    cv.setUint32(20, size, true); // Compressed size
    cv.setUint32(24, size, true); // Uncompressed size
    cv.setUint16(28, nameBytes.length, true); // File name length
    cv.setUint16(30, 0, true); // Extra field length
    cv.setUint16(32, 0, true); // Comment length
    cv.setUint16(34, 0, true); // Disk number start
    cv.setUint16(36, 0, true); // Internal attrs
    cv.setUint32(38, 0, true); // External attrs
    cv.setUint32(42, offset, true); // Local header offset
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // EOCD signature
  ev.setUint16(4, 0, true); // Disk number
  ev.setUint16(6, 0, true); // Central dir start disk
  ev.setUint16(8, validDocs.length, true); // Entries on disk
  ev.setUint16(10, validDocs.length, true); // Total entries
  ev.setUint32(12, centralSize, true); // Central dir size
  ev.setUint32(16, offset, true); // Central dir offset
  ev.setUint16(20, 0, true); // Comment length

  const totalLength = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalLength);
  let pos = 0;
  for (const part of localParts) {
    output.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    output.set(part, pos);
    pos += part.length;
  }
  output.set(eocd, pos);

  const finalZipName = zipFileName.toLowerCase().endsWith('.zip')
    ? zipFileName
    : `${zipFileName}.zip`;
  const zipAb = output.buffer.slice(
    output.byteOffset,
    output.byteOffset + output.byteLength
  ) as ArrayBuffer;
  triggerBlobDownload(new Blob([zipAb], { type: 'application/zip' }), finalZipName);
}

/**
 * Helper to collect all uploaded documents from a DispatchDocuments object with readable prefixes.
 */
export function collectDispatchDocuments(
  docs?: DispatchDocuments
): { slot: 'REQ' | 'PRM' | 'BDN'; label: string; doc: TransactionDocument }[] {
  if (!docs) return [];
  const items: {
    slot: 'REQ' | 'PRM' | 'BDN';
    label: string;
    doc: TransactionDocument;
  }[] = [];
  if (docs.bunkerRequest?.dataUrl) {
    items.push({
      slot: 'REQ',
      label: 'Bunker Request Form',
      doc: docs.bunkerRequest,
    });
  }
  if (docs.bunkerPermit?.dataUrl) {
    items.push({
      slot: 'PRM',
      label: 'Bunker Permit',
      doc: docs.bunkerPermit,
    });
  }
  if (docs.bdn?.dataUrl) {
    items.push({
      slot: 'BDN',
      label: 'BDN (Bunker Delivery Note)',
      doc: docs.bdn,
    });
  }
  return items;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
