// Shared helpers for the host screen and the phone page.
window.Q = (() => {
  const cfg = window.QUIZ_CONFIG;
  const client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  // Join a broadcast room. handlers = { eventName: fn(payload) }.
  function connect(room, handlers, onStatus) {
    const ch = client.channel("quizroom-" + room, {
      config: { broadcast: { self: false, ack: false } },
    });
    for (const [event, fn] of Object.entries(handlers)) {
      ch.on("broadcast", { event }, ({ payload }) => {
        try { fn(payload || {}); } catch (e) { console.error(e); }
      });
    }
    ch.subscribe((status) => onStatus && onStatus(status));
    return {
      send: (event, payload) => ch.send({ type: "broadcast", event, payload }).catch(() => {}),
      close: () => client.removeChannel(ch),
    };
  }

  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9 ]+/g, " ")
      .replace(/\b(the|a|an)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function lev(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }

  // Lenient match for typed answers.
  function isMatch(given, accepts) {
    const g = norm(given);
    if (!g) return false;
    return (accepts || []).some((ans) => {
      const n = norm(ans);
      if (!n) return false;
      if (g === n) return true;
      if (/\d/.test(n)) return false; // numbers must match exactly
      const tol = n.length >= 9 ? 2 : n.length >= 5 ? 1 : 0;
      return lev(g, n) <= tol;
    });
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function safeImg(src) {
    src = String(src || "");
    return /^(https:\/\/|images\/)[^"'<>\s]+$/.test(src) ? src : "";
  }

  const LETTERS = ["A", "B", "C", "D", "E", "F"];

  return { connect, norm, isMatch, esc, safeImg, LETTERS };
})();
