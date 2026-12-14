function filenameFromDisposition(disposition: string): string | undefined {
  let filename: string | undefined;
  const parameters = /(?:^|;)\s*(filename\*?)\s*=\s*(?:"((?:\\.|[^"\\])*)"|([^;]*))/gi;

  for (const [, name, quoted, unquoted] of disposition.matchAll(parameters)) {
    const value = quoted?.replace(/\\(.)/g, '$1') ?? unquoted?.trim();
    if (!value || !name) continue;
    if (name.toLowerCase() === 'filename') {
      filename = value;
      continue;
    }

    const encoded = /^UTF-8'[^']*'(.+)$/i.exec(value)?.[1];
    if (encoded) {
      try {
        return decodeURIComponent(encoded);
      } catch {
        return encoded;
      }
    }
  }

  return filename;
}

export function saveBlobResponse(response: unknown, fallbackName: string): void {
  const envelope =
    response && typeof response === 'object'
      ? (response as { data?: unknown; headers?: Record<string, unknown> })
      : undefined;
  const blob = response instanceof Blob ? response : envelope?.data;
  if (!(blob instanceof Blob)) {
    throw new Error('下载响应不是有效的二进制流');
  }

  const disposition = Object.entries(envelope?.headers ?? {}).find(
    ([name]) => name.toLowerCase() === 'content-disposition',
  )?.[1];
  const filename =
    typeof disposition === 'string' ? filenameFromDisposition(disposition) : undefined;
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename || fallbackName;
  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
