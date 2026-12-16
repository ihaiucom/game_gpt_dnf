// A mobile connection may be slow but healthy. Only cancel after an idle gap.
async function transfer(url, report, idleMs, retry) {
  const controller = new AbortController();
  let timer;
  function armTimeout() {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), idleMs);
  }
  armTimeout();
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: retry ? 'reload' : 'default',
    });
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
      throw Error('HTTP ' + response.status + ' ' + url);
    }
    if (!response.body?.getReader) {
      const blob = await response.blob();
      report(blob.size);
      return blob;
    }
    const reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      armTimeout();
      chunks.push(value);
      bytes += value.byteLength;
      report(bytes);
    }
    if (!bytes) throw Error('Empty file ' + url);
    return new Blob(chunks, { type: response.headers.get('content-type') || '' });
  } finally {
    clearTimeout(timer);
  }
}

export async function download(url, report = () => {}, onRetry = () => {}, idleMs = 15000) {
  try {
    return await transfer(url, report, idleMs, false);
  } catch {
    onRetry();
    return transfer(url, report, idleMs, true);
  }
}

// Use the build sizes even on chunked responses. Don't count retransmitted bytes twice.
export function byteProgress(files, update) {
  const total = Object.values(files).reduce((sum, file) => sum + file.size, 0);
  const received = {};
  let loaded = 0;
  return (name, bytes) => {
    const last = received[name] || 0;
    const current = Math.min(files[name].size, bytes);
    if (current <= last) return;
    loaded += current - last;
    received[name] = current;
    update(loaded / total);
  };
}
