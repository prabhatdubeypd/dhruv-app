/* After sleep, Windows does not always say that the laptop is awake again. Then the page in his window stays asleep: no voice, no camera, and an empty window when he is opened. This notices it.
   `line`: how many pages are talking to him, or null if his server gives no answer. `idle`: seconds since somebody touched the laptop. `locked`: the lock screen is up. */
export function makeWatch({ reload, restart, unlock }) {
  let seen = false, bad = 0, tried = false, closedAt = 0;
  return {
    /** Sleep or the lock screen began, or ended. */
    closed(on, now) { closedAt = on ? now : 0; },
    /** His page is gone. Showing it would show nothing. */
    dead: () => seen && bad > 0,
    tick(now, { line, idle, locked }) {
      if (locked || idle > 60) { bad = 0; tried = false; return; } // Nobody is there. The camera must not come on for a closed lid.
      if (closedAt && now - idle * 1000 > closedAt + 3000) { closedAt = 0; unlock(); } // Somebody has used the laptop since, so it is open.
      if (line === null) return;
      if (line > 0) { seen = true; bad = 0; tried = false; return; }
      if (!seen) return; bad ||= now;
      if (now - bad >= 16000) { bad = now; restart(); } else if (now - bad >= 6000 && !tried) { tried = true; reload(); }
    },
  };
}
