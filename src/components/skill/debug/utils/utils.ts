import { getMockBusinessDimensions } from '@/services/skillMarket/mock/businessDimensionsDefault';

export const businessDimensionOptions = getMockBusinessDimensions();

export function editMcpRequestBodyHeaders(
  headers: ReadonlyArray<{ key: string; value: string }>,
): Record<string, string> {
  return Object.fromEntries(
    headers.filter(({ key }) => key.trim()).map(({ key, value }) => [key.trim(), value]),
  );
}

export async function downloadSkill(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('下载失败');
  }
  return response.blob();
}

export function storagePathSegment(value: string, fallback: string): string {
  return (
    value
      .trim()
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .replace(/^-+|-+$/g, '') || fallback
  );
}

export function buildStorageFileDir(meta: { name: string; version: string }): string {
  return [
    'fuyao',
    'skills',
    storagePathSegment(meta.name, 'uploaded-skill'),
    storagePathSegment(meta.version, '1.0.0'),
  ].join('/');
}

function readEnvelopeRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

export function serviceSucceeded(value: unknown): boolean {
  const record = readEnvelopeRecord(value);
  const meta = readEnvelopeRecord(record.meta);
  if (typeof meta.success === 'boolean') {
    return meta.success;
  }
  if (record.success === false) {
    return false;
  }
  const code = record.code;
  return code === undefined || code === 0 || code === 200 || code === '0' || code === '200';
}
