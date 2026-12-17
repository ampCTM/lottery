// Per-field debouncing with a flush, so a quick tap on "copy" or a tab never uses stale input.

/**
 * @param {number} delay ms
 * @returns {{schedule:(key:string, fn:()=>void)=>void, flush:()=>void}}
 */
export function createDebouncer(delay, setTimer = setTimeout, clearTimer = clearTimeout) {
  const pending = new Map(); // key → {timer, fn}
  return {
    schedule(key, fn) {
      const prev = pending.get(key);
      if (prev) clearTimer(prev.timer);
      const timer = setTimer(() => {
        pending.delete(key);
        fn();
      }, delay);
      pending.set(key, { timer, fn });
    },
    flush() {
      const items = [...pending.values()];
      pending.clear();
      for (const { timer, fn } of items) {
        clearTimer(timer);
        fn();
      }
    },
  };
}
