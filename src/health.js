// Comparte una comprobación de MySQL entre consultas simultáneas de salud.
// Si MySQL se demora, responde a tiempo y conserva una sola consulta pendiente.
export function createHealthProbe(
  check,
  { cacheMs = 1000, timeoutMs = 2000, now = Date.now } = {},
) {
  let running = null,
    cached,
    cachedAt = 0;
  return async () => {
    if (cached !== undefined && now() - cachedAt < cacheMs) return cached;
    if (!running) {
      const pending = Promise.resolve()
        .then(check)
        .then(
          () => true,
          () => false,
        );
      running = pending;
      pending.then((result) => {
        cached = result;
        cachedAt = now();
        if (running === pending) running = null;
      });
    }
    let timer;
    try {
      return await Promise.race([
        running,
        new Promise((resolve) => {
          timer = setTimeout(() => resolve(false), timeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
}
