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
    // edit distance where swapping two neighbouring letters counts as one typo
    let pp = null, prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], pp[j - 2] + 1);
      }
      pp = prev; prev = cur;
    }
    return prev[n];
  }

  // Lenient match for typed answers.
  // Xmas = Christmas, and spaces don't matter ("every day" = "everyday").
  const key = (s) => norm(String(s || "").replace(/['’]/g, "")).replace(/\bxmas\b/g, "christmas").replace(/ /g, "");
  function isMatch(given, accepts, exact = false) {
    const g = key(given);
    if (!g) return false;
    return (accepts || []).some((ans) => {
      const n = key(ans);
      if (!n) return false;
      if (g === n) return true;
      if (exact || /\d/.test(n)) return false; // numbers must match exactly
      const tol = n.length >= 18 ? 4 : n.length >= 12 ? 3 : n.length >= 8 ? 2 : n.length >= 4 ? 1 : 0;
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

  const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

  // ---------- map ----------
  const VIEWS = {
    world: [-180, -58, 180, 84],
    europe: [-25, 30, 45, 71],
    usa: [-128, 22, -64, 52],
  };
  function viewOf(v) {
    const b = Array.isArray(v) ? v : VIEWS[v] || VIEWS.world;
    const [lonMin, latMin, lonMax, latMax] = b;
    const k = Math.cos(((latMin + latMax) / 2) * Math.PI / 180) || 1; // squash x so regions aren't stretched
    return { lonMin, latMin, lonMax, latMax, k: Math.max(0.35, k) };
  }
  const toXY = (V, lat, lon) => [(lon + 180) * V.k, 90 - lat];
  function fromXY(V, x, y) { return [90 - y, x / V.k - 180]; }

  // markers: [{lat, lon, kind: "pin"|"truth"|"mine", label}]
  // box: [x, y, w, h] to show only part of the map (zoomed in); pins stay the same size on screen
  function mapSvg(view, markers = [], box = null) {
    const V = viewOf(view);
    let x0 = (V.lonMin + 180) * V.k, y0 = 90 - V.latMax;
    let w = (V.lonMax - V.lonMin) * V.k, h = V.latMax - V.latMin;
    if (box) [x0, y0, w, h] = box;
    const r = w / 55;
    const m = markers.map((mk) => {
      const [x, y] = toXY(V, mk.lat, mk.lon);
      const label = mk.label ? `<text x="${x}" y="${y - r * 1.6}" font-size="${r * 1.5}" text-anchor="middle" class="mlabel">${esc(mk.label)}</text>` : "";
      if (mk.kind === "truth") {
        return `<g class="mtruth"><circle cx="${x}" cy="${y}" r="${r * 1.4}"/><circle cx="${x}" cy="${y}" r="${r * 0.5}" class="dot"/>${label}</g>`;
      }
      return `<g class="mpin ${mk.kind === "mine" ? "mine" : ""}"><circle cx="${x}" cy="${y}" r="${r * 0.8}"/>${label}</g>`;
    }).join("");
    return `<svg class="map" viewBox="${x0} ${y0} ${w} ${h}" data-view='${esc(JSON.stringify(Array.isArray(view) ? view : view || "world"))}'>
      <rect x="${x0 - w}" y="${y0 - h}" width="${w * 3}" height="${h * 3}" class="sea"/>
      <g transform="scale(${V.k} 1)"><path d="${window.WORLD_PATH || ""}" class="land" stroke-width="0.8" vector-effect="non-scaling-stroke"/></g>
      ${m}</svg>`;
  }
  // screen tap -> [lat, lon]
  function mapPoint(svg, clientX, clientY, view) {
    const pt = svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return fromXY(viewOf(view), p.x, p.y);
  }
  // the whole map's box for a view: [x, y, w, h]
  function mapBox(view) {
    const V = viewOf(view);
    return [(V.lonMin + 180) * V.k, 90 - V.latMax, (V.lonMax - V.lonMin) * V.k, V.latMax - V.latMin];
  }
  function km(a, b) {
    const R = 6371, rad = Math.PI / 180;
    const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  // ---------- picture with optional Santa hat ----------
  const HAT = `<svg viewBox="0 0 100 80" class="hat-svg"><path d="M8 62 C20 20 55 0 92 18 C78 22 70 34 66 62 Z" fill="#d62f3a"/><path d="M50 8 C70 4 88 10 92 18 C84 16 72 16 62 22 Z" fill="#a8202b" opacity=".6"/><rect x="2" y="58" width="72" height="16" rx="8" fill="#fff"/><circle cx="92" cy="20" r="9" fill="#fff"/></svg>`;
  function picture(q) {
    const src = safeImg(q.image);
    if (!src) return "";
    let hat = "";
    if (q.hat) {
      const h = Object.assign({ x: 50, y: 4, size: 34, rot: -12 }, q.hat === true ? {} : q.hat);
      hat = `<div class="hat" style="left:${+h.x}%;top:${+h.y}%;width:${+h.size}%;transform:translate(-50%,-50%) rotate(${+h.rot}deg)">${HAT}</div>`;
    }
    return `<div class="pic"><div class="picin"><img src="${esc(src)}" alt="">${hat}</div></div>`;
  }

  // ---------- drag to reorder (touch + mouse) ----------
  // list: element whose children have data-k. onChange(keys) after each drop.
  // opts.swap: drop onto another row to swap the two (nothing else moves); otherwise rows slide to make room
  function sortable(list, onChange, opts = {}) {
    let drag = null;
    const gap = () => parseFloat(getComputedStyle(list).rowGap) || 0;
    list.addEventListener("pointerdown", (e) => {
      const it = e.target.closest("[data-k]");
      if (!it || it.parentElement !== list || e.target.closest("button")) return;
      e.preventDefault();
      drag = { it, startY: e.clientY, id: e.pointerId };
      it.setPointerCapture(e.pointerId);
      it.classList.add("dragging");
    });
    // swap mode: which other row is the dragged one over?
    function overRow() {
      const r = drag.it.getBoundingClientRect(), mid = r.top + r.height / 2;
      return [...list.children].find((c) => c !== drag.it && (() => { const cr = c.getBoundingClientRect(); return mid >= cr.top && mid <= cr.bottom; })()) || null;
    }
    function settleSwap(e) {
      drag.it.style.transform = `translateY(${e.clientY - drag.startY}px)`;
      const t = overRow();
      if (t !== drag.target) { drag.target?.classList.remove("swaptarget"); t?.classList.add("swaptarget"); drag.target = t; }
    }
    function settle(e) {
      if (opts.swap) return settleSwap(e);
      const it = drag.it;
      const move = () => { it.style.transform = `translateY(${e.clientY - drag.startY}px)`; };
      move();
      // keep swapping until the dragged item sits between its neighbours (fast drags jump several rows)
      for (let guard = 0; guard < 50; guard++) {
        const r = it.getBoundingClientRect(), mid = r.top + r.height / 2;
        const next = it.nextElementSibling, prev = it.previousElementSibling;
        const nr = next && next.getBoundingClientRect(), pr = prev && prev.getBoundingClientRect();
        if (nr && mid > nr.top + nr.height / 2) { list.insertBefore(next, it); drag.startY += nr.height + gap(); move(); }
        else if (pr && mid < pr.top + pr.height / 2) { list.insertBefore(it, prev); drag.startY -= pr.height + gap(); move(); }
        else break;
      }
    }
    list.addEventListener("pointermove", (e) => { if (drag && e.pointerId === drag.id) settle(e); });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      settle(e);
      if (opts.swap && drag.target) { // swap the two rows
        const a = drag.it, b = drag.target, ph = document.createElement("div");
        b.classList.remove("swaptarget");
        list.replaceChild(ph, a); list.replaceChild(a, b); list.replaceChild(b, ph);
      }
      drag.it.style.transform = "";
      drag.it.classList.remove("dragging");
      drag = null;
      onChange([...list.children].map((c) => c.dataset.k));
    };
    list.addEventListener("pointerup", end);
    list.addEventListener("pointercancel", end);
  }

  // small round face photo wearing a Santa hat
  function face(src) {
    src = safeImg(src);
    return src ? `<span class="face"><img src="${esc(src)}" alt=""><span class="facehat">${HAT}</span></span>` : "";
  }

  // a person's photo from QUIZ.photos, matched by name (any capitals/spacing)
  function photoOf(name) {
    const photos = (window.QUIZ && window.QUIZ.photos) || {};
    const k = Object.keys(photos).find((n) => norm(n) === norm(name));
    return k ? safeImg(photos[k]) : "";
  }
  const avatar = (name, cls = "", given) => { const src = (given && safeImg(given)) || photoOf(name); return src ? `<img class="avatar ${cls}" src="${esc(src)}" alt="">` : ""; };

  function ord(n) { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

  return { connect, norm, isMatch, esc, safeImg, LETTERS, mapSvg, mapBox, mapPoint, km, picture, ord, sortable, face, photoOf, avatar };
})();
