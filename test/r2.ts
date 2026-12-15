/** An R2 bucket in memory: enough of it for the pictures. */
export function memoryR2() {
  const files = new Map<string, { bytes: ArrayBuffer; type: string; meta?: Record<string, string> }>();
  return {
    files,
    async head(key: string) {
      const f = files.get(key);
      return f ? { key, customMetadata: f.meta } : null;
    },
    async put(key: string, bytes: ArrayBuffer, opts?: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> }) {
      files.set(key, { bytes, type: opts?.httpMetadata?.contentType ?? "", meta: opts?.customMetadata });
    },
    async get(key: string) {
      const f = files.get(key);
      return f ? { body: new Blob([f.bytes]).stream(), httpMetadata: { contentType: f.type } } : null;
    },
  };
}
