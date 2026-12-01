(() => {
  const QZ = window.QUIZ;
  const KEY = "quizHostState3";
  const $app = document.getElementById("app");
  const $conn = document.getElementById("conn");
  const L = Q.LETTERS, esc = Q.esc;
  const quizHash = String(JSON.stringify(QZ).length);

  // =====================================================================
  //  Physical challenges
  //  Knockouts: everyone plays each round, the worst is out, until one is left.
  //  Tasks: everyone does something in the room, the host puts them in order.
  // =====================================================================
  const CH = {
    reaction: {
      title: "Reactions", icon: "⚡",
      how: "Your phone goes RED. The instant it turns GREEN, tap it. Too early or slowest = OUT. Last one standing wins.",
      timeout: (c) => c.delay + 3500, score: (v) => (v === -1 ? -Infinity : -v),
    },
    tapfrenzy: {
      title: "Tap Frenzy", icon: "👆",
      how: "Tap as fast as you can for 5 seconds. Fewest taps is OUT each round. Last one standing wins.",
      timeout: () => 3000 + 5000 + 3000, score: (v) => v,
    },
    shake: {
      title: "Shake It", icon: "📳", needs: "motion",
      how: "Shake your phone like a present you're trying to guess. 6 seconds a round. Weakest shaker is OUT each round. Hold on tight!",
      timeout: () => 3000 + 6000 + 3000, score: (v) => v,
    },
    stopclock: {
      title: "Stop the Clock", icon: "⏱️",
      how: "A clock counts up, then vanishes after 3 seconds. Tap STOP at exactly 10 seconds. Furthest away is OUT each round.",
      timeout: () => 2000 + 20000 + 2000, score: (v) => -Math.abs(v - 10000),
    },
    shout: {
      title: "Shout-o-meter", icon: "📣", needs: "mic",
      how: "When your phone says SHOUT, scream into it for 3 seconds. Quietest is OUT each round. Sorry, neighbours.",
      timeout: () => 3000 + 3000 + 3000, score: (v) => v,
    },
    task: { title: "Task", icon: "🏆", judge: true },
  };
  CH.fetch = CH.task;
  const chDef = (c) => CH[c.type] || CH.task;
  const chTitle = (c) => (chDef(c).judge ? c.title || "Task" : chDef(c).title);
  const chHow = (c) => (chDef(c).judge ? c.task || "" : chDef(c).how);

  // =====================================================================
  //  State (saved in this browser, so a refresh doesn't lose the game)
  // =====================================================================
  function newCode() {
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    let s = "";
    for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  }
  function fresh(room, players) {
    return {
      v: quizHash, room: room || newCode(), phase: "lobby", si: -1, steps: null,
      players: players || {}, kicked: {}, ans: {}, ov: {}, votes: {}, ch: {}, order: {},
      shuf: {}, face: {}, guess: {}, gorder: {}, gi: 0, gstage: "", gEnds: 0,
      endsAt: 0, voteEndsAt: 0, prevRanks: {},
      missions: null, missionDone: {}, missionOk: {},
    };
  }
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S || !S.room) S = fresh();
  if (S.v !== quizHash) S = fresh(S.room, S.phase === "lobby" ? S.players : {}); // questions changed
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));
  save();

  // =====================================================================
  //  Running order (challenges dropped in at random, mid-round)
  // =====================================================================
  // two people for a face-off, favouring whoever has come up least so far
  function pickFaceoff(si) {
    const seen = {};
    Object.entries(S.face).forEach(([k, ids]) => { if (+k !== si) ids.forEach((id) => { seen[id] = (seen[id] || 0) + 1; }); });
    return shuffle(candIds()).sort((a, b) => (seen[a] || 0) - (seen[b] || 0)).slice(0, 2);
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function buildSteps() {
    const steps = [];
    QZ.rounds.forEach((r, ri) => {
      if (!r.questions?.length) return;
      steps.push({ k: "round", r: ri });
      r.questions.forEach((_, qi) => steps.push({ k: "q", r: ri, i: qi }));
    });
    const chs = shuffle((QZ.challenges || []).map((_, ci) => ({ k: "ch", c: ci })));
    const slots = [];
    for (let i = 1; i < steps.length - 1; i++) {
      if (steps[i].k === "q" && steps[i + 1].k === "q" && steps[i].i >= 1) slots.push(i + 1);
    }
    const picks = [];
    if (chs.length && slots.length) {
      const per = slots.length / chs.length;
      for (let b = 0; b < chs.length; b++) {
        const lo = Math.floor(b * per), hi = Math.max(lo + 1, Math.floor((b + 1) * per));
        picks.push(slots[Math.min(slots.length - 1, lo + Math.floor(Math.random() * (hi - lo)))]);
      }
    }
    const uniq = [...new Set(picks)].sort((a, b) => b - a);
    uniq.forEach((pos, n) => steps.splice(pos, 0, chs[n]));
    chs.slice(uniq.length).forEach((c) => steps.push(c));
    // secret missions pop up halfway through round 1
    if (QZ.missions?.length) {
      const firstR = steps.find((s) => s.k === "round")?.r ?? 0;
      const half = Math.floor((QZ.rounds[firstR]?.questions.length || 0) / 2);
      const at = steps.findIndex((s) => s.k === "q" && s.r === firstR && s.i === half);
      steps.splice(at > 0 ? at : 1, 0, { k: "secret" });
    }
    return steps;
  }

  // =====================================================================
  //  Helpers
  // =====================================================================
  const step = (si = S.si) => S.steps?.[si];
  const qOf = (st) => (st && st.k === "q" ? QZ.rounds[st.r]?.questions[st.i] : null);
  const chOf = (st) => (st && st.k === "ch" ? QZ.challenges[st.c] : null);
  const curQ = () => qOf(step());
  const qTime = (st) => { const q = qOf(st); return q.time || QZ.rounds[st.r].time || QZ.defaultTime || 20; };
  const partsOf = (q) => q.parts || [q.accept || []];
  const pairName = (p) => (typeof p[0] === "string" ? p[0] : p[0].name);
  const playerIds = () => Object.keys(S.players);
  const playerCount = () => playerIds().length;
  const nameOf = (id) => (String(id).startsWith("x:") ? id.slice(2) : S.players[id]?.name || "?");
  // who can be voted for / come up in a face-off: the players plus QUIZ.extras (people who aren't playing)
  const candIds = () => {
    const taken = new Set(playerIds().map((id) => Q.norm(nameOf(id))));
    return [...playerIds(), ...(QZ.extras || []).filter((n) => !taken.has(Q.norm(n))).map((n) => "x:" + n)];
  };
  const cand = (id) => ({ id, name: nameOf(id), photo: Q.photoOf(nameOf(id)) || null });
  const isAbout = (q) => q.type === "about";
  const fixedAbout = (q) => isAbout(q) && Number.isInteger(q.answer);
  const placePts = (N, place) => (N <= 1 ? 1000 : Math.round((1000 * (N - place)) / (N - 1)));

  function answerText(q, si = S.si) {
    switch (q.type) {
      case "tension": return `10th: ${[].concat(q.list[9])[0]}`;
      case "choice": return q.options[q.answer];
      case "text": {
        const first = partsOf(q).map((p) => p[0] || "");
        if (!q.labels) return first.join("  +  ");
        const pairs = []; // song – artist
        for (let i = 0; i < first.length; i += 2) pairs.push(first.slice(i, i + 2).join(" – "));
        return pairs.join("  +  ");
      }
      case "pin": return q.place || "";
      case "number": return `${q.answer}${q.unit ? " " + q.unit : ""}`;
      case "about": { const t = aboutAnswer(si); return t === null ? "" : q.options[t]; }
    }
    return "";
  }

  function aboutTarget(si) {
    const q = qOf(step(si));
    const want = Q.norm(q?.person || "");
    return playerIds().find((id) => Q.norm(S.players[id].name) === want) || null;
  }
  function aboutAnswer(si) {
    const q = qOf(step(si));
    if (fixedAbout(q)) return q.answer;
    const t = aboutTarget(si);
    const a = t && S.ans[si]?.[t];
    return a ? a.a : null;
  }
  // which players answer this question
  function answerers(si) {
    const q = qOf(step(si));
    if (fixedAbout(q)) { const t = aboutTarget(si); return playerIds().filter((id) => id !== t); }
    return playerIds();
  }

  // =====================================================================
  //  Scoring
  // =====================================================================
  function textFrac(q, given) {
    const parts = partsOf(q), used = new Set();
    let c = 0;
    (Array.isArray(given) ? given : [given]).forEach((g) => {
      const k = parts.findIndex((p, i) => !used.has(i) && Q.isMatch(g, p));
      if (k >= 0) { used.add(k); c++; }
    });
    return c / parts.length;
  }
  // "aim for 10th": where an answer sits on the hidden list (1-based), or 0 if it isn't on it
  const NUMWORDS = /^(the )?(\d+(st|nd|rd|th)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b\s*/i;
  function tensionRank(q, given) {
    const g = String(Array.isArray(given) ? given[0] : given || "").trim();
    const tries = [g, g.replace(NUMWORDS, "")];
    const find = (exact) => q.list.findIndex((entry) => tries.some((t) => Q.isMatch(t, [].concat(entry), exact)));
    const k = find(true);  // an exact match beats a near one ("Home Alone 2" isn't "Home Alone")
    return (k >= 0 ? k : find(false)) + 1;
  }
  const tensionPts = (rank) => (!rank ? 0 : rank <= 10 ? rank * 100 : -(rank - 10) * 200);

  function frac(si, id) { // 0..1, how right
    const q = qOf(step(si));
    const ov = S.ov[si]?.[id];
    if (ov !== undefined) return ov ? 1 : 0;
    const a = S.ans[si]?.[id];
    if (!a || !q) return 0;
    switch (q.type) {
      case "choice": return a.a === q.answer ? 1 : 0;
      case "text": return textFrac(q, a.a);
      case "tension": return tensionPts(tensionRank(q, a.a)) > 0 ? 1 : 0;
      case "about": { const t = aboutAnswer(si); return t !== null && id !== aboutTarget(si) && a.a === t ? 1 : 0; }
      case "match": { const left = S.shuf[si].left; return a.a.filter((k, r) => k === left[r]).length / left.length; }
      case "order": return a.a.filter((k, pos) => k === pos).length / a.a.length;
    }
    return 0;
  }
  function choiceCounts(si) {
    const c = {};
    Object.values(S.ans[si] || {}).forEach((a) => { c[a.a] = (c[a.a] || 0) + 1; });
    return c;
  }
  function topChoices(si) {
    const c = choiceCounts(si), max = Math.max(0, ...Object.values(c));
    return max ? Object.keys(c).filter((k) => c[k] === max).map((k) => (/^\d+$/.test(k) ? +k : k)) : [];
  }
  function funnyVotes(si) {
    const c = {};
    Object.entries(S.votes[si] || {}).forEach(([voter, author]) => { if (voter !== author) c[author] = (c[author] || 0) + 1; });
    return c;
  }
  function numberPlaces(si) {
    const q = qOf(step(si)), ans = S.ans[si] || {};
    const list = Object.entries(ans).map(([id, a]) => ({ id, d: Math.abs(a.a - q.answer) })).sort((a, b) => a.d - b.d);
    const places = {};
    list.forEach((x, i) => { places[x.id] = i > 0 && x.d === list[i - 1].d ? places[list[i - 1].id] : i + 1; });
    return { places, N: list.length };
  }
  function whoWroteScore(si, id) {
    let s = 0;
    const order = S.gorder[si] || [], g = S.guess[si] || {};
    order.forEach((author, gi) => {
      const guesses = g[gi] || {};
      if (guesses[id] === author) s += 200; // spotted the author
      if (author === id) s += 100 * Object.values(guesses).filter((k) => k !== id).length; // fooled people
    });
    return s;
  }
  const pinKm = (q, a) => Q.km(a, [q.lat, q.lon]);

  function pts(si, id) {
    const st = step(si);
    if (!st) return 0;
    if (st.k === "ch") return S.ch[si]?.points?.[id] || 0;
    if (st.k !== "q") return 0;
    const q = qOf(st), a = S.ans[si]?.[id];
    switch (q.type) {
      case "pin": return a ? Math.round(1000 * Math.max(0, 1 - pinKm(q, a.a) / (q.range || 3000))) : 0;
      case "vote": case "poll": case "faceoff": return a && topChoices(si).includes(a.a) ? 500 : 0;
      case "funny": return 250 * (funnyVotes(si)[id] || 0);
      case "whowrote": return whoWroteScore(si, id);
      case "number": { if (!a) return 0; const { places, N } = numberPlaces(si); return placePts(N, places[id]); }
      case "match": case "order": return Math.round(1000 * frac(si, id));
      case "tension": return a ? tensionPts(tensionRank(q, a.a)) : 0;
      case "about":
        if (id === aboutTarget(si)) {
          const t = aboutAnswer(si);
          return t === null ? 0 : 100 * Object.entries(S.ans[si] || {}).filter(([pid, x]) => pid !== id && x.a === t).length;
        }
    }
    if (q.type === "text" && q.each) { // points for each right box
      const right = Math.round(frac(si, id) * partsOf(q).length);
      return Math.round(right * q.each * (1 + (a ? a.t : 0)));
    }
    const f = frac(si, id);
    return f ? Math.round((500 + 500 * (a ? a.t : 0)) * f) : 0;
  }
  function revealed(si) {
    if (si < S.si) return true;
    if (si > S.si) return false;
    if (["reveal", "board", "final"].includes(S.phase)) return true;
    return S.phase === "challenge" && S.ch[si]?.stage === "done";
  }
  function standings() {
    const n = S.steps ? S.steps.length : 0;
    const list = Object.entries(S.players).map(([id, p]) => {
      let score = 0;
      for (let i = 0; i < n; i++) if (revealed(i)) score += pts(i, id);
      if (missionsShown() && S.missionOk?.[id]) score += MISSION_PTS();
      return { id, name: p.name, score };
    });
    list.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    let rank = 0, last = null;
    list.forEach((p, i) => { if (p.score !== last) { rank = i + 1; last = p.score; } p.rank = rank; });
    return list;
  }

  // =====================================================================
  //  What the phones are told
  // =====================================================================
  function optionsFor(q, si) {
    if (q.type === "faceoff") return (S.face[si] || []).map(nameOf);
    return q.options || null;
  }
  function publicState() {
    const st = step();
    const s = { room: S.room, title: QZ.title, phase: S.phase, si: S.si, players: standings() };
    if (S.missions) {
      if (S.phase !== "lobby") assignMissions(); // anyone who joined late
      s.missions = Object.fromEntries(Object.entries(S.missions).map(([id, k]) => [id, QZ.missions[k]]));
      s.missionDone = Object.keys(S.missionDone || {});
      if (missionsShown()) { s.missionOk = Object.keys(S.missionOk || {}).filter((id) => S.missionOk[id]); s.missionPts = MISSION_PTS(); }
    }
    if (!st || st.k === "secret") return s;
    if (st.k !== "ch") {
      const R = QZ.rounds[st.r];
      s.round = { n: st.r + 1, of: QZ.rounds.length, title: R.title, subtitle: R.subtitle || "" };
    }
    if (st.k === "q") {
      const q = qOf(st), si = S.si;
      s.qn = st.i + 1;
      s.qof = QZ.rounds[st.r].questions.length;
      if (["question", "voting", "guess", "reveal"].includes(S.phase)) {
        s.q = {
          type: q.type, q: q.q, options: optionsFor(q, si), image: q.image || null, hat: q.hat || null,
          time: qTime(st), parts: q.type === "text" ? partsOf(q).length : 1, labels: q.labels || (q.type === "tension" ? ["Your answer"] : null),
          listLen: q.type === "tension" ? q.list.length : null,
          view: q.type === "pin" ? q.view || "world" : null, person: q.person || null,
          target: isAbout(q) ? aboutTarget(si) : null, fixed: fixedAbout(q), audio: !!(q.audio || q.clip), unit: q.unit || "",
          faceIds: q.type === "faceoff" ? S.face[si] : null,
          cands: q.type === "vote" ? candIds().map(cand) : q.type === "faceoff" ? (S.face[si] || []).map(cand) : null,
        };
        if (q.type === "match") {
          s.q.left = S.shuf[si].left.map((k) => ({ k, label: q.pairs[k][1] }));
          s.q.faces = !!q.faces; // names hidden until the reveal
          s.q.right = S.shuf[si].right.map((k) => ({ k, label: q.faces && S.phase !== "reveal" ? "" : pairName(q.pairs[k]), image: q.pairs[k][2] || null }));
        }
        if (q.type === "order") {
          s.q.items = S.shuf[si].items.map((k) => ({ k, label: q.items[k] }));
          s.q.top = q.top || "Top"; s.q.bottom = q.bottom || "Bottom";
        }
        s.answered = Object.keys(S.ans[si] || {});
      }
      if (S.phase === "question") s.remaining = Math.max(0, S.endsAt - Date.now());
      if (S.phase === "question" && q.type === "tension") {
        s.dup = S.dup?.[si] || null;
        s.claimed = Object.values(S.ans[si] || {}).filter((x) => tensionRank(q, x.a)).length;
      }
      if (S.phase === "voting") {
        s.remaining = Math.max(0, S.voteEndsAt - Date.now());
        s.q.voteTime = q.voteTime || 30;
        s.entries = (S.order[si] || []).map((aid) => ({ k: aid, text: S.ans[si][aid]?.a || "" }));
        s.voted = Object.keys(S.votes[si] || {});
      }
      if (S.phase === "guess") {
        const author = S.gorder[si][S.gi];
        const guesses = S.guess[si]?.[S.gi] || {};
        s.guess = {
          gi: S.gi, of: S.gorder[si].length, text: S.ans[si][author].a, stage: S.gstage,
          time: q.guessTime || 15, remaining: Math.max(0, S.gEnds - Date.now()),
          guessed: Object.keys(guesses),
        };
        // the author isn't sent until it's revealed (phones spot their own answer by its text)
        if (S.gstage === "shown") { s.guess.author = author; s.guess.right = Object.keys(guesses).filter((v) => guesses[v] === author); }
      }
      if (S.phase === "reveal") s.reveal = revealData();
    }
    if (st.k === "ch") s.ch = publicCh();
    return s;
  }

  function revealData() {
    const si = S.si, q = curQ(), ans = S.ans[si] || {};
    const r = { type: q.type, answerText: answerText(q), results: {} };
    for (const id of playerIds()) {
      const a = ans[id];
      r.results[id] = { answered: !!a, frac: frac(si, id), pts: pts(si, id) };
      if (q.type === "pin" && a) r.results[id].km = Math.round(pinKm(q, a.a));
      if (q.type === "number" && a) r.results[id].guess = a.a;
      if (q.type === "tension" && a) Object.assign(r.results[id], { rank: tensionRank(q, a.a), said: a.a[0] });
    }
    if (q.type === "choice") r.answer = q.answer;
    if (q.type === "tension") r.answerText = [].concat(q.list[9])[0];
    if (q.type === "pin") Object.assign(r, { lat: q.lat, lon: q.lon });
    if (["vote", "poll", "faceoff"].includes(q.type)) {
      r.counts = choiceCounts(si); r.top = topChoices(si);
      r.topText = r.top.map((k) => (q.type === "vote" ? nameOf(k) : optionsFor(q, si)[k])).join(" & ");
    }
    if (q.type === "funny") {
      const v = funnyVotes(si);
      r.entries = Object.keys(ans).map((id) => ({ id, text: ans[id].a, votes: v[id] || 0 })).sort((a, b) => b.votes - a.votes);
    }
    if (q.type === "match") r.answerText = q.pairs.map((p) => `${pairName(p)} → ${p[1]}`).join(" · ");
    if (q.type === "order") r.answerText = q.items.join(" → ");
    if (isAbout(q)) {
      const t = aboutAnswer(si);
      r.answer = t;
      r.answerText = t === null ? `${q.person} didn't answer!` : q.options[t];
      r.target = aboutTarget(si);
    }
    return r;
  }

  // =====================================================================
  //  Realtime
  // =====================================================================
  let conn = null;
  function connect() {
    if (conn) conn.close();
    conn = Q.connect(S.room, { join: onJoin, answer: onAnswer, mission: onMission, vote: onVote, guess: onGuess, chres: onChres, hello: broadcast }, (status) => {
      $conn.className = "conn " + (status === "SUBSCRIBED" ? "ok" : "bad");
      $conn.textContent = status === "SUBSCRIBED" ? "Live" : "Reconnecting…";
      if (status === "SUBSCRIBED") broadcast();
    });
  }
  function broadcast() { if (conn) conn.send("state", publicState()); }
  setInterval(broadcast, 2000);

  function onJoin({ id, name }) {
    name = String(name || "").trim().replace(/\s+/g, " ").slice(0, 20);
    if (!id || !name) return;
    id = String(id).slice(0, 64);
    if (S.kicked[id]) return conn.send("reject", { id, reason: "The host removed you from this game." });
    const taken = Object.entries(S.players).some(([pid, p]) => pid !== id && p.name.toLowerCase() === name.toLowerCase());
    if (taken) return conn.send("reject", { id, reason: `"${name}" is already taken. Try another name.` });
    const changed = !S.players[id] || S.players[id].name !== name;
    S.players[id] = { name };
    if (changed) { save(); render(); }
    broadcast();
  }

  const isPerm = (a, n) => Array.isArray(a) && a.length === n && new Set(a).size === n && a.every((k) => Number.isInteger(k) && k >= 0 && k < n);

  function onAnswer({ id, si, a }) {
    if (S.phase !== "question" || si !== S.si || !S.players[id]) return;
    const bucket = (S.ans[si] ||= {});
    if (bucket[id]) return broadcast(); // first answer counts
    const q = curQ();
    if (fixedAbout(q) && id === aboutTarget(si)) return;
    switch (q.type) {
      case "choice": case "about": case "poll":
        a = Number(a);
        if (!Number.isInteger(a) || a < 0 || a >= q.options.length) return;
        break;
      case "faceoff":
        a = Number(a);
        if (!Number.isInteger(a) || a < 0 || a >= (S.face[si] || []).length) return;
        break;
      case "tension": {
        a = [String((Array.isArray(a) ? a[0] : a) || "").trim().slice(0, 80)];
        if (!a[0]) return;
        // a race: each answer on the list can only be claimed once
        const k = tensionRank(q, a);
        if (k && Object.values(bucket).some((x) => tensionRank(q, x.a) === k)) {
          ((S.dup ||= {})[si] ||= {})[id] = a[0];
          save(); broadcast();
          return;
        }
        break;
      }
      case "text": {
        const n = partsOf(q).length;
        a = (Array.isArray(a) ? a : [a]).slice(0, n).map((x) => String(x || "").trim().slice(0, 80));
        if (!a.some(Boolean)) return;
        break;
      }
      case "funny": case "whowrote":
        a = String(a || "").trim().slice(0, 140);
        if (!a) return;
        break;
      case "vote":
        if (!candIds().includes(a)) return;
        break;
      case "pin":
        if (!Array.isArray(a) || a.length !== 2 || !a.every((x) => Number.isFinite(+x))) return;
        a = [Math.max(-90, Math.min(90, +a[0])), ((+a[1] + 540) % 360) - 180];
        break;
      case "number":
        a = Number(a);
        if (!Number.isFinite(a)) return;
        break;
      case "match":
        a = (a || []).map(Number);
        if (!isPerm(a, q.pairs.length)) return;
        break;
      case "order":
        a = (a || []).map(Number);
        if (!isPerm(a, q.items.length)) return;
        break;
      default: return;
    }
    const t = Math.max(0, Math.min(1, (S.endsAt - Date.now()) / (qTime(step()) * 1000)));
    bucket[id] = { a, t };
    save(); render(); broadcast();
    if (answerers(si).every((pid) => bucket[pid])) {
      setTimeout(() => { if (S.phase === "question" && S.si === si) endQuestion(); }, 1200);
    }
  }

  function onVote({ id, si, k }) {
    if (S.phase !== "voting" || si !== S.si || !S.players[id] || id === k || !S.ans[si]?.[k]) return;
    const v = (S.votes[si] ||= {});
    if (v[id]) return broadcast();
    v[id] = k;
    save(); render(); broadcast();
    if (Object.keys(v).length >= playerCount()) {
      setTimeout(() => { if (S.phase === "voting" && S.si === si) reveal(); }, 1200);
    }
  }

  function onGuess({ id, si, gi, k }) {
    if (S.phase !== "guess" || si !== S.si || gi !== S.gi || S.gstage !== "guessing") return;
    const author = S.gorder[si][gi];
    if (!S.players[id] || id === author || !S.players[k]) return;
    const g = ((S.guess[si] ||= {})[gi] ||= {});
    if (g[id]) return broadcast();
    g[id] = k;
    save(); render(); broadcast();
    if (playerIds().filter((p) => p !== author).every((p) => g[p])) {
      setTimeout(() => { if (S.phase === "guess" && S.gi === gi && S.gstage === "guessing") showAuthor(); }, 900);
    }
  }

  // =====================================================================
  //  Host actions
  // =====================================================================
  // =====================================================================
  //  Secret missions: everyone gets one, but the screen says only one person has
  // =====================================================================
  const MISSION_PTS = () => QZ.missionPoints || 500;
  function assignMissions() {
    S.missions ||= {};
    const used = {};
    Object.values(S.missions).forEach((k) => { used[k] = (used[k] || 0) + 1; });
    shuffle(playerIds()).forEach((id) => {
      if (S.missions[id] !== undefined) return;
      const k = shuffle(QZ.missions.map((_, i) => i)).sort((a, b) => (used[a] || 0) - (used[b] || 0))[0];
      S.missions[id] = k; used[k] = (used[k] || 0) + 1;
    });
  }
  function onMission({ id }) {
    if (!S.missions || S.missions[id] === undefined || S.phase === "missions" || S.phase === "final") return;
    (S.missionDone ||= {})[id] = true;
    save(); broadcast();
  }
  const missionsShown = () => S.phase === "missions" || S.phase === "final";

  function start() {
    S.steps = buildSteps();
    S.si = -1;
    advance();
  }
  function advance() {
    Music.stop();
    S.si++;
    const st = step();
    if (!st) {
      if (S.missions && S.phase !== "missions") { S.phase = "missions"; S.missionOk = { ...(S.missionDone || {}) }; }
      else S.phase = "final";
      save(); render(); broadcast(); return;
    }
    if (st.k === "secret") { S.phase = "secret"; assignMissions(); }
    else if (st.k === "round") S.phase = "round";
    else if (st.k === "q") {
      const q = curQ(), si = S.si;
      S.phase = "question";
      S.ans[si] = {};
      if (q.type === "match") {
        const idx = q.pairs.map((_, i) => i);
        S.shuf[si] = { left: shuffle([...idx]), right: shuffle([...idx]) };
      }
      if (q.type === "order") S.shuf[si] = { items: shuffle(q.items.map((_, i) => i)) };
      if (q.type === "faceoff") S.face[si] = pickFaceoff(si);
      S.endsAt = Date.now() + qTime(st) * 1000;
      if (q.clip) Music.playUrl(`${q.clip}.mp3`);
      else if (q.audio) Music.play(q.audio);
    } else if (st.k === "ch") {
      S.phase = "challenge";
      const c = chOf(st);
      S.ch[S.si] = { type: c.type, stage: "intro", round: 0, alive: playerIds(), entrants: playerIds(), res: {}, out: [], points: {}, token: "" };
      Sound.siren();
    }
    save(); render(); broadcast();
  }
  function endQuestion() {
    const q = curQ(), si = S.si;
    const authors = Object.keys(S.ans[si] || {});
    if (q.type === "funny" && authors.length >= 2) {
      S.order[si] = shuffle(authors);
      S.phase = "voting";
      S.voteEndsAt = Date.now() + (q.voteTime || 30) * 1000;
      S.votes[si] = {};
      save(); render(); broadcast();
      return;
    }
    if (q.type === "whowrote" && authors.length >= 2) {
      S.gorder[si] = shuffle(authors);
      S.guess[si] = {};
      S.phase = "guess";
      startGuess(0);
      return;
    }
    reveal();
  }
  function startGuess(gi) {
    S.gi = gi;
    S.gstage = "guessing";
    S.gEnds = Date.now() + (curQ().guessTime || 15) * 1000;
    save(); render(); broadcast();
  }
  function showAuthor() { S.gstage = "shown"; save(); render(); broadcast(); }
  function reveal() {
    S.phase = "reveal";
    const q = curQ();
    if (q.clip) Music.playUrl(`${q.clip}-reveal.mp3`); // play the real thing
    else if (q.audio) Music.play(q.audio, true); // play the real thing
    save(); render(); broadcast();
  }
  function afterStep() {
    const next = step(S.si + 1);
    if (!next || next.k === "round" || step().k === "ch") { S.phase = "board"; Music.stop(); save(); render(); broadcast(); }
    else advance();
  }
  function leaveBoard() {
    S.prevRanks = Object.fromEntries(standings().map((p) => [p.id, p.rank]));
    advance();
  }
  function newGame() {
    Music.stop();
    if (conn) conn.send("state", { room: S.room, phase: "closed" });
    S = fresh(); save(); connect(); render();
  }
  function kick(id) {
    S.kicked[id] = true;
    delete S.players[id];
    save(); render(); broadcast();
    conn.send("reject", { id, reason: "The host removed you from this game." });
  }
  function toggle(id) {
    (S.ov[S.si] ||= {})[id] = !(frac(S.si, id) === 1);
    save(); render(); broadcast();
  }

  // =====================================================================
  //  Physical challenges (host side)
  // =====================================================================
  const curCh = () => S.ch[S.si];
  let chTimer = null;

  function publicCh() {
    const cs = curCh(), c = chOf(step()), def = chDef(c);
    return {
      type: def.judge ? "task" : cs.type, title: chTitle(c), how: chHow(c), button: c.button || "", race: !!c.race,
      needs: def.needs || null, judge: !!def.judge, stage: cs.stage, round: cs.round, token: cs.token, delay: cs.delay || 0,
      elapsed: cs.stage === "run" ? Date.now() - cs.startAt : 0, time: c.time || 0,
      alive: cs.alive, entrants: cs.entrants, res: cs.res, lastOut: cs.lastOut || [],
      ranking: cs.ranking || null,
    };
  }

  function runRound() {
    const cs = curCh(), def = chDef(chOf(step()));
    cs.round++;
    cs.stage = "run";
    cs.token = Math.random().toString(36).slice(2, 10);
    cs.res = {};
    cs.lastOut = [];
    cs.counter = 0;
    cs.delay = cs.type === "reaction" ? 2000 + Math.floor(Math.random() * 4000) : 0;
    cs.startAt = Date.now();
    clearTimeout(chTimer);
    const to = def.timeout ? def.timeout(cs) : 0;
    if (to) chTimer = setTimeout(() => endRound(cs.token), to);
    save(); render(); broadcast();
  }

  function onChres({ id, token, v }) {
    const cs = curCh();
    if (S.phase !== "challenge" || !cs || cs.stage !== "run" || token !== cs.token) return;
    if (!cs.alive.includes(id) || cs.res[id] !== undefined) return broadcast();
    const def = chDef(chOf(step()));
    v = Number(v);
    if (!Number.isFinite(v)) return;
    if (def.judge) v = ++cs.counter; // finishing order
    if (cs.type === "reaction" && v !== -1) v = Math.max(80, Math.min(5000, Math.round(v))); // under 80ms is a guess
    if (cs.type === "tapfrenzy") v = Math.max(0, Math.min(150, Math.round(v)));
    cs.res[id] = v;
    save(); render(); broadcast();
    if (!def.judge && cs.alive.every((pid) => cs.res[pid] !== undefined)) setTimeout(() => endRound(cs.token), 600);
  }

  function endRound(token) {
    const cs = curCh();
    if (!cs || cs.token !== token || cs.stage !== "run") return;
    clearTimeout(chTimer);
    const def = chDef(chOf(step()));

    if (def.judge) {
      // host puts everyone in order; start with whoever pressed "done" first
      const pressed = Object.keys(cs.res).sort((a, b) => cs.res[a] - cs.res[b]);
      cs.order = [...pressed, ...cs.entrants.filter((id) => !pressed.includes(id) && S.players[id])];
      cs.stage = "judge";
      save(); render(); broadcast();
      return;
    }

    const alive = cs.alive;
    const sc = (id) => (cs.res[id] === undefined ? -Infinity : def.score(cs.res[id]));
    const worst = Math.min(...alive.map(sc));
    let out = alive.filter((id) => sc(id) === worst);
    if (out.length >= alive.length) out = []; // everyone tied: replay the round
    cs.lastOut = out;
    if (out.length) cs.out.push(out);
    cs.alive = alive.filter((id) => !out.includes(id));
    if (cs.alive.length <= 1) {
      const places = {};
      cs.alive.forEach((id) => { places[id] = 1; });
      let remaining = cs.alive.length;
      for (let g = cs.out.length - 1; g >= 0; g--) {
        cs.out[g].forEach((id) => { places[id] = remaining + 1; });
        remaining += cs.out[g].length;
      }
      finishCh(places);
    } else {
      cs.stage = "roundover";
    }
    save(); render(); broadcast();
  }

  // place for each person in the host's order; "=" joins someone to the place above (a draw)
  function judgedPlaces(cs) {
    const places = {};
    cs.order.forEach((id, i) => { places[id] = i > 0 && cs.ties?.[id] ? places[cs.order[i - 1]] : i + 1; });
    return places;
  }
  function lockRanking() {
    const cs = curCh();
    const places = judgedPlaces(cs);
    finishCh(places);
    save(); render(); broadcast();
  }

  function finishCh(places) {
    const cs = curCh();
    cs.stage = "done";
    const N = cs.entrants.length;
    cs.points = {};
    for (const [id, p] of Object.entries(places)) cs.points[id] = placePts(N, p);
    cs.ranking = Object.entries(places)
      .map(([id, place]) => ({ id, place, pts: cs.points[id], v: cs.res[id] }))
      .sort((a, b) => a.place - b.place);
  }

  function fmtVal(type, v) {
    if (v === undefined || v === null) return "—";
    switch (type) {
      case "reaction": return v === -1 ? "TOO EARLY" : `${v} ms`;
      case "tapfrenzy": return `${v} taps`;
      case "shake": return `${v} power`;
      case "stopclock": return `${(v / 1000).toFixed(2)} s`;
      case "shout": return `${v} loudness`;
    }
    return `done ${Q.ord(v)}`;
  }

  // =====================================================================
  //  Sounds
  // =====================================================================
  let actx = null;
  const ac = () => (actx ||= new (window.AudioContext || window.webkitAudioContext)());
  const Sound = {
    siren() {
      try {
        const c = ac(); c.resume();
        const o = c.createOscillator(), g = c.createGain();
        o.type = "sawtooth";
        const t = c.currentTime;
        for (let i = 0; i < 4; i++) {
          o.frequency.setValueAtTime(520, t + i * 0.6);
          o.frequency.linearRampToValueAtTime(1100, t + i * 0.6 + 0.3);
          o.frequency.linearRampToValueAtTime(520, t + i * 0.6 + 0.6);
        }
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.05);
        g.gain.setValueAtTime(0.12, t + 2.3);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
        o.connect(g).connect(c.destination);
        o.start(t); o.stop(t + 2.5);
      } catch { /* no audio */ }
    },
  };

  // =====================================================================
  //  Music: song files chosen on this laptop, effects done in the browser
  // =====================================================================
  const Music = (() => {
    const DB = "quizMusic";
    let files = {};
    const buffers = {};
    let playing = [];
    let lastSpec = null;

    function idb() {
      return new Promise((res, rej) => {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore("files");
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    }
    async function loadSaved() {
      try {
        const db = await idb();
        await new Promise((res) => {
          const req = db.transaction("files", "readonly").objectStore("files").openCursor();
          req.onsuccess = () => { const c = req.result; if (c) { files[c.key] = c.value; c.continue(); } else res(); };
          req.onerror = () => res();
        });
      } catch { /* ignore */ }
    }
    async function add(fileList) {
      const db = await idb().catch(() => null);
      for (const f of fileList) {
        if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(f.name)) continue;
        files[f.name] = f;
        if (db) {
          await new Promise((res) => {
            const tx = db.transaction("files", "readwrite");
            tx.objectStore("files").put(f, f.name);
            tx.oncomplete = res; tx.onerror = res;
          });
        }
      }
    }
    async function clear() {
      files = {};
      for (const k in buffers) delete buffers[k];
      try { const db = await idb(); db.transaction("files", "readwrite").objectStore("files").clear(); } catch { /* ignore */ }
    }
    const fileFor = (song) => {
      const n = Q.norm(song);
      return Object.keys(files).find((k) => Q.norm(k.replace(/\.[a-z0-9]+$/i, "")).includes(n));
    };
    function needed() {
      const songs = [];
      QZ.rounds.forEach((r) => r.questions.forEach((q) => {
        if (!q.audio || q.clip) return;
        (Array.isArray(q.audio) ? q.audio : [q.audio]).forEach((a) => songs.push(a.song));
      }));
      return [...new Set(songs)];
    }
    async function buffer(song) {
      const f = fileFor(song);
      if (!f) return null;
      if (!buffers[f]) buffers[f] = await ac().decodeAudioData(await files[f].arrayBuffer());
      return buffers[f];
    }
    function stop() {
      playing.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } });
      playing = [];
    }
    async function play(spec, plain = false) {
      stop();
      lastSpec = { spec, plain };
      const c = ac();
      await c.resume();
      const specs = Array.isArray(spec) ? spec : [spec];
      const t0 = c.currentTime + 0.1;
      for (const s of specs) {
        const b = await buffer(s.song).catch(() => null);
        if (!b) continue;
        const effect = plain ? "normal" : s.effect || "normal";
        const isIntro = s.effect === "intro";
        const start = Math.min(b.duration - 1, s.start ?? (isIntro ? 0 : 30));
        let length = s.length ?? (isIntro ? 1.5 : 12);
        if (plain) length = Math.max(length, 12);
        length = Math.min(length, b.duration - start);
        const src = c.createBufferSource();
        let offset = start;
        if (effect === "reverse") {
          const sr = b.sampleRate, from = Math.floor(start * sr), n = Math.floor(length * sr);
          const rb = c.createBuffer(b.numberOfChannels, n, sr);
          for (let ch = 0; ch < b.numberOfChannels; ch++) {
            const d = b.getChannelData(ch), out = rb.getChannelData(ch);
            for (let i = 0; i < n; i++) out[i] = d[from + n - 1 - i] || 0;
          }
          src.buffer = rb; offset = 0;
        } else src.buffer = b;
        const rate = effect === "chipmunk" ? 1.75 : effect === "slow" ? 0.6 : 1;
        src.playbackRate.value = rate;
        const g = c.createGain();
        g.gain.value = specs.length > 1 ? 0.7 : 0.95;
        let node = src;
        if (effect === "underwater") {
          const f = c.createBiquadFilter();
          f.type = "lowpass"; f.frequency.value = 380; f.Q.value = 4;
          node.connect(f); node = f;
        }
        node.connect(g).connect(c.destination);
        const dur = length / rate;
        g.gain.setValueAtTime(g.gain.value, t0 + Math.max(0, dur - 0.3));
        g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
        src.start(t0, offset, length);
        playing.push(src);
      }
    }
    // a ready-made clip from the site (made by tools/make-clips.js)
    const urlBuffers = {};
    async function playUrl(url) {
      stop();
      lastSpec = { url };
      const c = ac();
      await c.resume();
      try {
        if (!urlBuffers[url]) urlBuffers[url] = fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); }).then((a) => c.decodeAudioData(a));
        const b = await urlBuffers[url];
        if (lastSpec?.url !== url) return; // moved on while loading
        const src = c.createBufferSource();
        src.buffer = b;
        src.connect(c.destination);
        src.start();
        playing.push(src);
      } catch { delete urlBuffers[url]; }
    }
    // fetch a clip ahead of time so it starts instantly
    const preload = (url) => { if (!urlBuffers[url]) urlBuffers[url] = fetch(url).then((r) => r.arrayBuffer()).then((a) => ac().decodeAudioData(a)).catch(() => { delete urlBuffers[url]; }); };
    const replay = () => lastSpec && (lastSpec.url ? playUrl(lastSpec.url) : play(lastSpec.spec, lastSpec.plain));
    return { loadSaved, add, clear, needed, fileFor, play, playUrl, preload, stop, replay, has: () => Object.keys(files).length };
  })();

  // =====================================================================
  //  Rendering
  // =====================================================================
  const joinUrl = () => new URL("./", location.href).href + "?room=" + S.room;

  function header() {
    const st = step();
    if (!st) return "";
    let left = "";
    if (st.k === "q") left = `Round ${st.r + 1}: ${esc(QZ.rounds[st.r].title)} · Q${st.i + 1}/${QZ.rounds[st.r].questions.length}`;
    if (st.k === "ch") left = "⚠️ Physical challenge";
    return `<div class="qhead"><span>${left}</span><span class="roomtag">Room ${esc(S.room)}</span></div>`;
  }

  function musicPanel() {
    const need = Music.needed();
    if (!need.length) return "";
    const missing = need.filter((s) => !Music.fileFor(s));
    return `<details class="music" ${missing.length ? "open" : ""}>
      <summary>🎵 Song files: ${need.length - missing.length} of ${need.length} found</summary>
      <p class="muted small">Choose your audio files (select a whole bunch at once). They stay on this laptop and nothing is uploaded.
      A file counts if its name contains the song name.</p>
      <label class="btn ghost small-btn">Choose song files<input id="musicfiles" type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" multiple hidden></label>
      ${Music.has() ? `<button id="musicclear" class="link">forget files</button>` : ""}
      ${missing.length ? `<p class="small">Missing: ${missing.map((m) => `<span class="miss">${esc(m)}</span>`).join(" ")}</p>` : `<p class="small ok">All songs ready ✓</p>`}
    </details>`;
  }

  const optGrid = (opts) => `<div class="opts n${opts.length}">${opts.map((o, i) => `<div class="opt o${i}"><b>${L[i]}</b>${esc(o)}</div>`).join("")}</div>`;

  function questionBody(q) {
    const si = S.si;
    switch (q.type) {
      case "choice": return optGrid(q.options);
      case "about": return `<p class="typehint">${q.fixed || fixedAbout(q) ? `${esc(q.person)} answered this before the quiz. Guess what she said!` : `${esc(q.person)}: pick your honest answer. Everyone else: guess what ${esc(q.person)} picked!`}</p>${optGrid(q.options)}`;
      case "poll": return `<p class="typehint">Score if you side with the majority</p>${optGrid(q.options)}`;
      case "faceoff": {
        const [a, b] = (S.face[si] || []).map(nameOf);
        return `<div class="faceoff"><div class="fo o0">${Q.avatar(a, "big")}${esc(a || "?")}</div><div class="vs">VS</div><div class="fo o1">${Q.avatar(b, "big")}${esc(b || "?")}</div></div><p class="typehint">Vote on your phone. Score if you side with the majority.</p>`;
      }
      case "pin": return `<div class="mapwrap">${Q.mapSvg(q.view || "world")}</div><p class="typehint">Drop your pin on your phone</p>`;
      case "vote": return `<p class="typehint">Vote on your phone 🗳️</p>`;
      case "funny": return `<p class="typehint">Type your funniest answer on your phone ✍️</p>`;
      case "whowrote": return `<p class="typehint">Type your answer on your phone. It'll be shown anonymously, then everyone guesses who wrote it 🕵️</p>`;
      case "tension": return `<p class="typehint">🏁 It's a race: each answer can only be claimed once!<br>🎯 There are ${q.list.length} answers on the list. Aim for <b>number 10</b>.<br>#1–10 score 100–1000 · #11–${q.list.length} LOSE 200–${(q.list.length - 10) * 200} · not on the list: 0</p>`;
      case "number": return `<p class="typehint">Type a number on your phone. Closest wins${q.unit ? ` (in ${esc(q.unit)})` : ""}</p>`;
      case "match": {
        const sh = S.shuf[si];
        return `<div class="matchgrid host"><div class="mcol">${sh.left.map((k) => `<div class="mcell left">${esc(q.pairs[k][1])}</div>`).join("")}</div>
          <div class="mcol">${sh.right.map((k) => `<div class="mcell right ${q.faces ? "faceonly" : ""}">${Q.face(q.pairs[k][2])}${q.faces ? "" : `<span>${esc(pairName(q.pairs[k]))}</span>`}</div>`).join("")}</div></div>
          <p class="typehint">Drag the ${q.faces ? "faces" : "names"} on your phone to line them up</p>`;
      }
      case "order": return `<div class="orderlist host">${S.shuf[si].items.map((k) => `<div class="mcell">${esc(q.items[k])}</div>`).join("")}</div>
          <p class="typehint">Drag them into order on your phone: <b>${esc(q.top || "Top")}</b> at the top, <b>${esc(q.bottom || "Bottom")}</b> at the bottom</p>`;
    }
    return `<p class="typehint">Type your answer on your phone</p>`;
  }

  function render() {
    let html = "";
    const st = step();
    const q = curQ();

    if (S.phase === "lobby") {
      const url = joinUrl();
      let qrSvg = "";
      try { const qr = qrcode(0, "M"); qr.addData(url); qr.make(); qrSvg = qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true }); } catch { qrSvg = ""; }
      const names = Object.entries(S.players)
        .map(([id, p]) => `<span class="chip">${esc(p.name)}<button class="x" data-kick="${esc(id)}" title="Remove">×</button></span>`).join("");
      const nq = QZ.rounds.reduce((n, r) => n + r.questions.length, 0);
      html = `
        <h1 class="title">${esc(QZ.title)}</h1>
        <div class="joinbox">
          <div class="qr">${qrSvg}</div>
          <div class="joininfo">
            <p class="muted">Scan the code, or go to</p>
            <p class="url">${esc(url.replace(/\?room=.*/, ""))}</p>
            <p class="muted">and enter room code</p>
            <p class="code">${esc(S.room)}</p>
          </div>
        </div>
        <h2>${playerCount()} player${playerCount() === 1 ? "" : "s"} in</h2>
        <div class="chips">${names || '<span class="muted">Waiting for people to join…</span>'}</div>
        <div class="actions"><button id="primary" class="btn big" ${playerCount() ? "" : "disabled"}>Start quiz</button></div>
        <p class="muted small center-text">${QZ.rounds.length} rounds · ${nq} questions · ${(QZ.challenges || []).length} surprise physical challenges · Space/Enter moves on</p>
        ${musicPanel()}`;
    } else if (S.phase === "round") {
      const R = QZ.rounds[st.r];
      html = `<div class="roundcard"><p class="muted">Round ${st.r + 1} of ${QZ.rounds.length}</p>
        <h1 class="title huge-title">${esc(R.title)}</h1>
        ${R.subtitle ? `<p class="sub">${esc(R.subtitle)}</p>` : ""}
        <div class="actions"><button id="primary" class="btn big">Let's go</button></div></div>`;
    } else if (S.phase === "question") {
      const answered = Object.keys(S.ans[S.si] || {}).length;
      const missingAudio = !q.clip && q.audio && (Array.isArray(q.audio) ? q.audio : [q.audio]).some((a) => !Music.fileFor(a.song));
      html = `${header()}
        <div class="timer" id="timer"></div>
        <h1 class="question">${esc(q.q)}</h1>
        ${missingAudio ? `<p class="warn">⚠️ Song file not loaded. Start a new game and choose the song files on the start screen.</p>` : ""}
        ${Q.picture(q)}
        ${questionBody(q)}
        <div class="actions">
          <span class="count">${answered} / ${answerers(S.si).length} answered</span>
          ${q.audio || q.clip ? `<button id="replay" class="btn ghost">🔊 Play again</button>` : ""}
          <button id="primary" class="btn">${q.type === "funny" ? "Start voting" : q.type === "whowrote" ? "Start guessing" : "Reveal answer"}</button>
        </div>`;
    } else if (S.phase === "voting") {
      const order = S.order[S.si] || [];
      const voted = Object.keys(S.votes[S.si] || {}).length;
      html = `${header()}
        <div class="timer" id="timer"></div>
        <h1 class="question small">${esc(q.q)}</h1>
        ${Q.picture(q)}
        <p class="typehint">Vote for the funniest on your phone (not your own!)</p>
        <div class="entries">${order.map((aid, i) => `<div class="entry"><b>${i + 1}</b>${esc(S.ans[S.si][aid].a)}</div>`).join("")}</div>
        <div class="actions"><span class="count">${voted} / ${playerCount()} voted</span>
        <button id="primary" class="btn">Reveal votes</button></div>`;
    } else if (S.phase === "guess") {
      const author = S.gorder[S.si][S.gi], g = S.guess[S.si]?.[S.gi] || {};
      const n = S.gorder[S.si].length;
      const shown = S.gstage === "shown";
      const right = Object.keys(g).filter((v) => g[v] === author);
      html = `${header()}
        ${shown ? "" : `<div class="timer" id="timer"></div>`}
        <p class="sub">${esc(q.q)} · ${S.gi + 1} of ${n}</p>
        <div class="bigquote">“${esc(S.ans[S.si][author].a)}”</div>
        ${shown ? `<p class="answer">Written by <b>${esc(nameOf(author))}</b></p>
          <p class="center-text">${right.length ? `Spotted by ${esc(right.map(nameOf).join(", "))}` : `Nobody guessed it! ${esc(nameOf(author))} fooled everyone 😈`}</p>`
          : `<p class="typehint">Who wrote this? Guess on your phone</p><p class="count center-text">${Object.keys(g).length} / ${playerCount() - 1} guessed</p>`}
        <div class="actions"><button id="primary" class="btn">${shown ? (S.gi + 1 < n ? "Next one" : "Show scores") : "Reveal who wrote it"}</button></div>`;
    } else if (S.phase === "reveal") {
      html = `${header()}<h1 class="question small">${esc(q.q)}</h1>${q.type === "pin" ? "" : Q.picture(q)}${revealBody(q)}${q.quote ? `<div class="bigquote small">“${esc(q.quote)}”</div>` : ""}
        <div class="actions">${q.audio || q.clip ? `<button id="replay" class="btn ghost">🔊 Play again</button>` : ""}
        <button id="primary" class="btn">${nextLabel()}</button></div>`;
    } else if (S.phase === "challenge") {
      html = challengeView();
    } else if (S.phase === "board") {
      html = `${header()}<h1 class="title">Leaderboard</h1>${boardList(standings().slice(0, 12), true)}
        <div class="actions"><button id="primary" class="btn big">${step(S.si + 1) ? "Keep going" : "Final results"}</button></div>`;
    } else if (S.phase === "secret") {
      html = `<div class="chbanner secret">🤫 TOP SECRET 🤫</div><h1 class="title huge-title">Secret mission</h1>
        <p class="sub">ONE of you has just been sent a secret mission on your phone.</p>
        <p class="sub">Complete it before the end of the quiz, without getting caught, for <b>${MISSION_PTS()} bonus points</b>.</p>
        <p class="muted center-text">Nobody else knows who it is… keep your eyes open 👀</p>
        <div class="actions"><button id="primary" class="btn big">On with the quiz</button></div>`;
    } else if (S.phase === "missions") {
      const rows = playerIds().map((id) => {
        const ok = !!S.missionOk?.[id], said = !!S.missionDone?.[id];
        return `<li><span class="pname">${Q.avatar(nameOf(id), "small")}${esc(nameOf(id))}</span><span class="mtext">${esc(QZ.missions[S.missions[id]] || "")}${said ? ` <em class="muted">(says they did it)</em>` : ""}</span>
          <button class="tie ${ok ? "on" : ""}" data-mission="${esc(id)}">${ok ? `✓ +${MISSION_PTS()}` : "✗"}</button></li>`;
      }).join("");
      html = `<h1 class="title">🤫 Plot twist…</h1><p class="sub">EVERYONE had a secret mission!</p>
        <ol class="missionlist">${rows}</ol><p class="muted small center-text">Tap ✓ / ✗ to decide who really did it</p>
        <div class="actions"><button id="primary" class="btn big">Final results</button></div>`;
    } else if (S.phase === "final") {
      const s = standings();
      const pod = [s[1], s[0], s[2]].map((p, i) => p ? `
        <div class="pod p${[2, 1, 3][i]}"><div class="pname">${esc(p.name)}</div><div class="pscore">${p.score}</div><div class="block">${p.rank}</div></div>` : `<div class="pod empty"></div>`).join("");
      html = `<h1 class="title">Final results 🎄</h1><div class="podium">${pod}</div>
        ${s.length > 3 ? boardList(s.slice(3), false) : ""}
        <div class="actions"><button id="copy" class="btn ghost">Copy results</button><button id="newgame" class="btn ghost">New game</button></div>`;
    }

    if (S.phase !== "final") {
      html += `<div class="corner">${S.phase !== "lobby" ? `<button id="skip" class="link">Skip ⏭</button>` : ""}
        <button id="newgame" class="link">${S.phase === "lobby" ? "New room code" : "New game"}</button></div>`;
    }

    $app.innerHTML = html;
    const judge = document.getElementById("judgelist");
    if (judge) Q.sortable(judge, (keys) => { curCh().order = keys; save(); render(); });
    tick();
  }

  function nextLabel() {
    const next = step(S.si + 1);
    if (!next || next.k === "round") return "Show leaderboard";
    if (next.k === "ch") return "Next…";
    return "Next question";
  }

  function revealBody(q) {
    const si = S.si, ans = S.ans[si] || {};
    const countsBars = (opts, right, skip) => {
      const counts = opts.map((_, i) => Object.entries(ans).filter(([id, a]) => a.a === i && !(skip && id === skip)).length);
      const max = Math.max(1, ...counts);
      return `<div class="opts n${opts.length} revealed">${opts.map((o, i) => `
        <div class="opt o${i} ${right.includes(i) ? "right" : "wrong"}"><b>${L[i]}</b>${esc(o)}${right.includes(i) ? " ✓" : ""}
        <span class="bar" style="width:${(counts[i] / max) * 100}%"></span><span class="n">${counts[i]}</span></div>`).join("")}</div>`;
    };
    switch (q.type) {
      case "choice": return countsBars(q.options, [q.answer]);
      case "about": {
        const right = aboutAnswer(si);
        return `<p class="answer">${right === null ? `${esc(q.person)} didn't answer! 🙈` : `${esc(q.person)} said: <b>${esc(q.options[right])}</b>`}</p>${countsBars(q.options, right === null ? [] : [right], aboutTarget(si))}`;
      }
      case "poll": return `<p class="answer">The majority says: <b>${esc(topChoices(si).map((k) => q.options[k]).join(" & ") || "nobody voted")}</b></p>${countsBars(q.options, topChoices(si))}`;
      case "faceoff": {
        const opts = optionsFor(q, si), top = topChoices(si);
        return `${top.length === 1 ? Q.avatar(opts[top[0]], "winner") : ""}<p class="answer">${top.length === 1 ? `<b>${esc(opts[top[0]])}</b> wins, obviously` : "It's a draw!"}</p>${countsBars(opts, top)}`;
      }
      case "tension": {
        const by = {}, off = [];
        Object.entries(ans).forEach(([id, a]) => { const k = tensionRank(q, a.a); if (k) (by[k] ||= []).push(id); else off.push(`${nameOf(id)} (“${a.a[0]}”)`); });
        const rows = q.list.map((entry, i) => {
          const k = i + 1, who = by[k] || [], p = tensionPts(k);
          return `<li class="${k === 10 ? "ten" : k > 10 ? "neg" : ""}"><span class="rank">${k}</span><span class="tname">${esc([].concat(entry)[0])}</span>
            <span class="twho">${esc(who.map(nameOf).join(", "))}</span><span class="tpts">${p > 0 ? "+" : ""}${p}</span></li>`;
        }).join("");
        return `<ol class="tlist">${rows}</ol>${off.length ? `<p class="muted small center-text">Not on the list (0): ${esc(off.join(", "))}</p>` : ""}`;
      }
      case "text": {
        const rows = Object.entries(S.players).map(([id, p]) => {
          const a = ans[id], f = frac(si, id);
          const txt = a ? a.a.filter(Boolean).join(" / ") : "no answer";
          const cls = !a ? "none" : f === 1 ? "right" : f > 0 ? "half" : "wrong";
          return `<button class="ans ${cls}" data-toggle="${esc(id)}" ${a ? "" : "disabled"}>
            <span class="who">${esc(p.name)}</span><span class="what">${esc(txt)}</span><span class="mark">${!a ? "" : f === 1 ? "✓" : f > 0 ? "½" : "✗"}</span></button>`;
        }).join("");
        return `<p class="answer">Answer: <b>${esc(answerText(q))}</b></p><div class="answers">${rows}</div>
          <p class="muted small center-text">Tap an answer to mark it right or wrong</p>`;
      }
      case "pin": {
        const marks = Object.entries(ans).map(([id, a]) => ({ lat: a.a[0], lon: a.a[1], kind: "pin", label: nameOf(id) }));
        marks.push({ lat: q.lat, lon: q.lon, kind: "truth", label: q.place });
        const list = Object.entries(ans).map(([id, a]) => ({ id, km: pinKm(q, a.a) })).sort((a, b) => a.km - b.km);
        return `<div class="pinreveal">${Q.safeImg(q.image) ? Q.picture(q) : ""}<div class="mapwrap">${Q.mapSvg(q.view || "world", marks)}</div></div>
          <p class="answer">It's <b>${esc(q.place)}</b></p>
          <ol class="board small">${list.map((x, i) => `<li><span class="rank">${i + 1}</span><span class="pname">${esc(nameOf(x.id))}</span><span class="muted">${Math.round(x.km).toLocaleString()} km</span><span class="pscore">+${pts(si, x.id)}</span></li>`).join("")}</ol>`;
      }
      case "number": {
        const list = Object.entries(ans).map(([id, a]) => ({ id, g: a.a, d: Math.abs(a.a - q.answer) })).sort((a, b) => a.d - b.d);
        return `<p class="answer">Answer: <b>${esc(answerText(q))}</b></p>
          <ol class="board small">${list.map((x, i) => `<li><span class="rank">${i + 1}</span><span class="pname">${esc(nameOf(x.id))}</span><span class="muted">guessed ${esc(x.g)}</span><span class="pscore">+${pts(si, x.id)}</span></li>`).join("")}</ol>`;
      }
      case "match": {
        const rows = q.pairs.map((p, k) => {
          const n = Object.values(ans).filter((a) => a.a[S.shuf[si].left.indexOf(k)] === k).length;
          return `<div class="mrow"><span class="mcell left">${esc(p[1])}</span><span class="mcell right">${Q.face(p[2])}<span>${esc(pairName(p))}</span></span><span class="muted">${n} got it</span></div>`;
        }).join("");
        return `<div class="matchreveal">${rows}</div>${scoreList(si)}`;
      }
      case "order": return `<div class="orderlist host"><p class="muted">${esc(q.top || "Top")}</p>${q.items.map((it, i) => `<div class="mcell"><b>${i + 1}</b> ${esc(it)}</div>`).join("")}<p class="muted">${esc(q.bottom || "Bottom")}</p></div>${scoreList(si)}`;
      case "vote": {
        const c = choiceCounts(si), top = topChoices(si);
        const rows = Object.entries(c).sort((a, b) => b[1] - a[1]);
        return `${top.length ? `<div class="winners">${top.map((id) => Q.avatar(nameOf(id), "winner")).join("")}</div>` : ""}<p class="answer">${top.length ? `The people have spoken: <b>${esc(top.map(nameOf).join(" & "))}</b>` : "Nobody voted!"}</p>
          <ol class="board small">${rows.map(([id, n]) => `<li><span class="pname">${esc(nameOf(id))}</span><span class="pscore">${n} vote${n === 1 ? "" : "s"}</span></li>`).join("")}</ol>
          <p class="muted small center-text">Everyone who voted with the majority gets 500 points</p>`;
      }
      case "funny": {
        const v = funnyVotes(si);
        const rows = Object.keys(ans).sort((a, b) => (v[b] || 0) - (v[a] || 0));
        return `<div class="entries">${rows.map((id, i) => `<div class="entry ${i === 0 && v[id] ? "winner" : ""}"><b>${v[id] || 0}</b><span>${esc(ans[id].a)}<em>${esc(nameOf(id))}</em></span></div>`).join("")}</div>
          <p class="muted small center-text">250 points per vote</p>`;
      }
      case "whowrote": return `<p class="muted center-text">200 for each author you spotted · 100 for each person you fooled</p>${scoreList(si)}`;
    }
    return "";
  }

  function scoreList(si) {
    const list = playerIds().map((id) => ({ id, p: pts(si, id) })).sort((a, b) => b.p - a.p);
    return `<ol class="board small">${list.map((x) => `<li><span class="pname">${esc(nameOf(x.id))}</span><span class="pscore">+${x.p}</span></li>`).join("")}</ol>`;
  }

  function challengeView() {
    const cs = curCh(), c = chOf(step()), def = chDef(c);
    const head = `<div class="chbanner">⚠️ PHYSICAL CHALLENGE ⚠️</div>`;
    const title = `<h1 class="title huge-title">${def.icon} ${esc(chTitle(c))}</h1>`;
    if (cs.stage === "intro") {
      return `${head}${title}<p class="sub">${esc(chHow(c))}</p>
        ${def.judge ? `<p class="muted center-text">${c.time ? `${c.time} seconds. ` : ""}You'll put everyone in order at the end.</p>` : ""}
        ${def.needs === "mic" ? `<p class="warn">Everyone: tap “Turn on microphone” on your phone now</p>` : ""}
        ${def.needs === "motion" ? `<p class="warn">iPhone users: tap “Turn on motion” on your phone now</p>` : ""}
        <div class="actions"><button id="primary" class="btn big">${def.judge ? "GO!" : "Start round 1"}</button></div>`;
    }
    const rows = (ids, showOut) => ids.map((id) => {
      const out = showOut && cs.lastOut?.includes(id);
      return `<li class="${out ? "out" : ""}"><span class="pname">${esc(nameOf(id))}</span>
        <span class="pscore">${out ? "OUT · " : ""}${fmtVal(cs.type, cs.res[id])}</span></li>`;
    }).join("");
    if (cs.stage === "run") {
      if (def.judge) {
        const order = Object.keys(cs.res).sort((a, b) => cs.res[a] - cs.res[b]);
        return `${head}<h1 class="title">${def.icon} ${esc(chTitle(c))}</h1><p class="go small-go">${esc(c.task || "GO!")}</p>
          ${c.time ? `<div class="timer" id="tasktimer"></div>` : ""}
          ${c.race ? `<ol class="board small">${order.map((id, i) => `<li><span class="rank">${i + 1}</span><span class="pname">${esc(nameOf(id))}</span><span class="pscore">done</span></li>`).join("")}</ol>` : ""}
          <div class="actions"><button id="primary" class="btn big">Time to judge ⚖️</button></div>`;
      }
      const done = cs.alive.filter((id) => cs.res[id] !== undefined).length;
      return `${head}${title}<p class="sub">Round ${cs.round} · ${cs.alive.length} left</p>
        <p class="go">GO GO GO!</p>
        <div class="actions"><span class="count">${done} / ${cs.alive.length} done</span>
        <button id="primary" class="btn">End round</button></div>`;
    }
    if (cs.stage === "judge") {
      return `${head}<h1 class="title">${def.icon} ${esc(chTitle(c))}: your verdict</h1>
        <p class="sub">Drag everyone into order. Best at the top. Tap <b>=</b> for a draw with the person above.</p>
        <ol class="judgelist" id="judgelist">${(() => { const pl = judgedPlaces(cs); return cs.order.map((id, i) => `<li data-k="${esc(id)}"><span class="place">${pl[id]}</span><span class="grip">⠿</span><span class="pname">${esc(nameOf(id))}</span>${cs.res[id] !== undefined ? `<span class="muted">${c.race ? "pressed" : "done"} ${Q.ord(cs.res[id])}</span>` : ""}${i > 0 ? `<button class="tie ${cs.ties?.[id] ? "on" : ""}" data-tie="${esc(id)}" title="Draw with the person above">=</button>` : ""}</li>`).join(""); })()}</ol>
        <div class="actions"><button id="primary" class="btn big">Lock in ranking</button></div>`;
    }
    if (cs.stage === "roundover") {
      const sorted = [...cs.alive, ...cs.lastOut];
      return `${head}${title}<p class="sub">Round ${cs.round}: ${cs.lastOut.length ? `${esc(cs.lastOut.map(nameOf).join(", "))} ${cs.lastOut.length > 1 ? "are" : "is"} OUT!` : "Tie! Replay the round."}</p>
        <ol class="board small">${rows(sorted, true)}</ol>
        <div class="actions"><button id="primary" class="btn big">Round ${cs.round + 1} (${cs.alive.length} left)</button></div>`;
    }
    if (cs.stage === "done") {
      return `${head}${title}<p class="sub">Results</p>
        <ol class="board">${(cs.ranking || []).map((r) => `<li><span class="rank">${r.place}</span><span class="pname">${esc(nameOf(r.id))}</span>
        <span class="pscore">+${r.pts}</span></li>`).join("")}</ol>
        <div class="actions"><button id="primary" class="btn big">Back to the quiz</button></div>`;
    }
    return "";
  }

  function boardList(list, showMove) {
    return `<ol class="board">${list.map((p) => {
      let move = "";
      const before = S.prevRanks[p.id];
      if (showMove && before) {
        if (before > p.rank) move = `<span class="up">▲${before - p.rank}</span>`;
        else if (before < p.rank) move = `<span class="down">▼${p.rank - before}</span>`;
      }
      return `<li><span class="rank">${p.rank}</span><span class="pname">${esc(p.name)}</span>${move}<span class="pscore">${p.score}</span></li>`;
    }).join("")}</ol>`;
  }

  function showTimer(el, left) {
    if (!el) return;
    el.textContent = Math.ceil(left / 1000);
    el.classList.toggle("low", left < 5000);
  }
  function tick() {
    if (S.phase === "question") {
      const left = Math.max(0, S.endsAt - Date.now());
      showTimer(document.getElementById("timer"), left);
      if (left <= 0) endQuestion();
    } else if (S.phase === "voting") {
      const left = Math.max(0, S.voteEndsAt - Date.now());
      showTimer(document.getElementById("timer"), left);
      if (left <= 0) reveal();
    } else if (S.phase === "guess" && S.gstage === "guessing") {
      const left = Math.max(0, S.gEnds - Date.now());
      showTimer(document.getElementById("timer"), left);
      if (left <= 0) showAuthor();
    } else if (S.phase === "challenge") {
      const el = document.getElementById("tasktimer"), cs = curCh(), c = chOf(step());
      if (el && c.time) {
        const left = Math.max(0, cs.startAt + c.time * 1000 - Date.now());
        if (left > 0) showTimer(el, left); else { el.textContent = "⏰"; el.classList.add("low"); }
      }
    }
  }
  setInterval(tick, 250);

  // If the page was refreshed mid-challenge round, close that round.
  if (S.phase === "challenge" && curCh()?.stage === "run") {
    const cs = curCh(), def = chDef(chOf(step()));
    const to = def.timeout ? def.timeout(cs) : 0;
    if (to) setTimeout(() => endRound(cs.token), Math.max(0, cs.startAt + to - Date.now()));
  }

  // =====================================================================
  //  Clicks & keys
  // =====================================================================
  function primary() {
    switch (S.phase) {
      case "lobby": return start();
      case "secret": return advance();
      case "missions": S.phase = "final"; save(); render(); broadcast(); return;
      case "round": return advance();
      case "question": return endQuestion();
      case "voting": return reveal();
      case "guess":
        if (S.gstage === "guessing") return showAuthor();
        if (S.gi + 1 < S.gorder[S.si].length) return startGuess(S.gi + 1);
        return reveal();
      case "reveal": return afterStep();
      case "board": return leaveBoard();
      case "challenge": {
        const cs = curCh();
        if (cs.stage === "intro" || cs.stage === "roundover") return runRound();
        if (cs.stage === "run") return endRound(cs.token);
        if (cs.stage === "judge") return lockRanking();
        if (cs.stage === "done") return afterStep();
      }
    }
  }

  let confirmNew = 0;
  $app.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t || t.disabled) return;
    if (t.dataset.kick) return kick(t.dataset.kick);
    if (t.dataset.toggle) return toggle(t.dataset.toggle);
    if (t.dataset.mission) { S.missionOk[t.dataset.mission] = !S.missionOk[t.dataset.mission]; save(); render(); return broadcast(); }
    if (t.dataset.tie) { const cs = curCh(); const ties = (cs.ties ||= {}); ties[t.dataset.tie] = !ties[t.dataset.tie]; save(); return render(); }
    if (t.id === "primary") return primary();
    if (t.id === "replay") return Music.replay();
    if (t.id === "skip") {
      if (S.phase === "challenge") { const cs = curCh(); cs.stage = "done"; cs.points = {}; cs.ranking = []; return afterStep(); }
      return advance();
    }
    if (t.id === "musicclear") { Music.clear().then(render); return; }
    if (t.id === "newgame") {
      if (S.phase === "lobby" && !playerCount()) return newGame();
      if (Date.now() - confirmNew < 3000) return newGame();
      confirmNew = Date.now();
      t.textContent = "Tap again to end this game";
      setTimeout(() => { if (t.isConnected) render(); }, 3000);
    } else if (t.id === "copy") {
      const text = `${QZ.title}: results\n` + standings().map((p) => `${p.rank}. ${p.name} (${p.score})`).join("\n");
      navigator.clipboard?.writeText(text).then(() => { t.textContent = "Copied!"; }, () => { t.textContent = "Couldn't copy"; });
    }
  });
  $app.addEventListener("change", async (e) => {
    if (e.target.id === "musicfiles") { await Music.add(e.target.files); render(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") {
      const b = document.getElementById("primary");
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    }
  });

  Music.loadSaved().then(() => { if (S.phase === "lobby") render(); });
  QZ.rounds.forEach((r) => r.questions.forEach((q) => { if (q.clip) { Music.preload(`${q.clip}.mp3`); Music.preload(`${q.clip}-reveal.mp3`); } }));
  connect();
  render();
})();
