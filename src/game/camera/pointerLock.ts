/**
 * Mouse-look without holding a button: lock the pointer (cursor hidden) until Esc. Browsers only grant a lock
 * inside a click or key press, so this is called from those handlers; refusals are harmless (drag-look remains).
 */
export function lockPointer() {
  if (typeof document === 'undefined' || document.pointerLockElement || matchMedia('(pointer: coarse)').matches) return;
  const el = document.querySelector('canvas');
  try { const r = el?.requestPointerLock?.() as unknown; if (r instanceof Promise) r.catch(() => {}); } catch { /* not allowed right now */ }
}
