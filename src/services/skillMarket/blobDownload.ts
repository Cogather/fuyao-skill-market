import type { AxiosResponse } from "axios";

/** 从响应里安全取 Blob；支持 AxiosResponse 或直接是 Blob 的两种形态。 */
function extractBlob(response: unknown): Blob | null {
  if (response instanceof Blob) {
    return response;
  }
  const resp = response as Partial<AxiosResponse> | null;
  if (resp && resp.data instanceof Blob) {
    return resp.data;
  }
  throw new Error('下载响应不是有效的二进制流');
}

/** 从 Content-Disposition 头里解析文件名，解析失败时返回 fallback */
function parseFilename(disposition: unknown, fallback: string): string {
  if (typeof disposition !== 'string' || !disposition) {
    return fallback;
  }
  const match = /filename\*?=(?:UTF-8'')?["']?([^"';]+)/i.exec(disposition);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1])

    } catch {
      return match[1]
    }
  }
  return fallback;
}

/**
 * 把 blob 响应保存到本地：createObjectURL -> `<a>.click()` -> revokeObjectURL
 * @param response axios blob 响应 (2xx, 拦截器透传的 AxiosResponse)
 * @param fallbackName Content-Disposition 缺失时的兜底文件名
 */
export function saveBlobResponse(response: unknown, fallbackName: string): void {
  const blob = extractBlob(response);
  const headers = (response as Partial<AxiosResponse> | null)?.headers;
  const disposition =
    headers && typeof headers === `object`
      ? (headers as Record<string, unknown>)['content-disposition']
      : undefined;
  const filename = parseFilename(disposition, fallbackName);
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener'
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    // 异步 revoke，避免 click 尚未触达下载就被回收
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
