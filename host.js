(() => {
  const QZ = window.QUIZ;
  const QS = QZ.questions;
  const KEY = "quizHostState";
  const $app = document.getElementById("app");
  const $conn = document.getElementById("conn");
  const L = Q.LETTERS;

  // ---------- state (saved in this browser so a refresh doesn't lose the game) ----------
  function newCode() {
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    let s = "";
    for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  }
  function fresh() {
    return { room: newCode(), phase: "lobby", qi: -1, players: {}, kicked: {}, answers: {}, overrides: {}, endsAt: 0, prevRanks: {} };
  }
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S || !S.room) S = fresh();
  if (S.qi >= QS.length) S.qi = QS.length - 1;
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));
  save();

  const qTime = (q) => q.time || QZ.defaultTime || 20;
  const correctText = (q) => (q.type === "choice" ? q.options[q.answer] : (q.accept || [])[0] || "");

  // ---------- scoring ----------
  function isCorrect(qi, id) {
    const ov = S.overrides[qi]?.[id];
    if (ov !== undefined) return ov;
    const a = S.answers[qi]?.[id];
    if (!a) return false;
    const q = QS[qi];
    return q.type === "choice" ? a.a === q.answer : Q.isMatch(a.a, q.accept);
  }
  function pts(qi, id) {
    const a = S.answers[qi]?.[id];
    if (!a || !isCorrect(qi, id)) return 0;
    return Math.round(500 + 500 * a.t); // 500 for correct + up to 500 speed bonus
  }
  const revealedUpTo = () => (S.phase === "question" ? S.qi - 1 : S.qi);
  function standings() {
    const upTo = revealedUpTo();
    const list = Object.entries(S.players).map(([id, p]) => {
      let score = 0;
      for (let i = 0; i <= upTo; i++) score += pts(i, id);
      return { id, name: p.name, score };
    });
    list.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    let rank = 0, last = null;
    list.forEach((p, i) => { if (p.score !== last) { rank = i + 1; last = p.score; } p.rank = rank; });
    return list;
  }

  // ---------- what phones are told ----------
  function publicState() {
    const q = QS[S.qi];
    const st = { room: S.room, title: QZ.title, phase: S.phase, qi: S.qi, total: QS.length, players: standings() };
    if (q && (S.phase === "question" || S.phase === "reveal")) {
      st.q = { type: q.type, q: q.q, options: q.options || null, image: q.image || null, time: qTime(q) };
      st.answered = Object.keys(S.answers[S.qi] || {});
    }
    if (S.phase === "question") st.remaining = Math.max(0, S.endsAt - Date.now());
    if (S.phase === "reveal") {
      st.reveal = { answer: q.type === "choice" ? q.answer : null, answerText: correctText(q), results: {} };
      for (const id of Object.keys(S.players)) {
        st.reveal.results[id] = { answered: !!S.answers[S.qi]?.[id], correct: isCorrect(S.qi, id), pts: pts(S.qi, id) };
      }
    }
    return st;
  }

  // ---------- realtime ----------
  let conn = null;
  function connect() {
    if (conn) conn.close();
    conn = Q.connect(S.room, { join: onJoin, answer: onAnswer, hello: broadcast }, (status) => {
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

  function onAnswer({ id, qi, a }) {
    if (S.phase !== "question" || qi !== S.qi || !S.players[id]) return;
    const bucket = (S.answers[qi] ||= {});
    if (bucket[id]) return broadcast(); // first answer counts
    const q = QS[qi];
    if (q.type === "choice") {
      a = Number(a);
      if (!Number.isInteger(a) || a < 0 || a >= q.options.length) return;
    } else {
      a = String(a || "").trim().slice(0, 80);
      if (!a) return;
    }
    const t = Math.max(0, Math.min(1, (S.endsAt - Date.now()) / (qTime(q) * 1000)));
    bucket[id] = { a, t };
    save(); render(); broadcast();
    if (Object.keys(bucket).length >= Object.keys(S.players).length) {
      setTimeout(() => { if (S.phase === "question" && S.qi === qi) reveal(); }, 1200);
    }
  }

  // ---------- host actions ----------
  function nextQuestion() {
    S.prevRanks = Object.fromEntries(standings().map((p) => [p.id, p.rank]));
    if (S.qi + 1 >= QS.length) return finish();
    S.qi++;
    S.phase = "question";
    S.answers[S.qi] = {};
    S.endsAt = Date.now() + qTime(QS[S.qi]) * 1000;
    save(); render(); broadcast();
  }
  function reveal() { S.phase = "reveal"; save(); render(); broadcast(); }
  function board() { S.phase = "board"; save(); render(); broadcast(); }
  function finish() { S.phase = "final"; save(); render(); broadcast(); }
  function newGame() {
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
    (S.overrides[S.qi] ||= {})[id] = !isCorrect(S.qi, id);
    save(); render(); broadcast();
  }

  // ---------- rendering ----------
  const esc = Q.esc;
  const joinUrl = () => new URL("./", location.href).href + "?room=" + S.room;
  const playerCount = () => Object.keys(S.players).length;

  function qHeader() {
    return `<div class="qhead"><span>Question ${S.qi + 1} of ${QS.length}</span><span class="roomtag">Room ${esc(S.room)}</span></div>`;
  }
  function qImage(q) {
    const src = Q.safeImg(q.image);
    return src ? `<img class="qimg" src="${esc(src)}" alt="">` : "";
  }

  function render() {
    let html = "";
    const q = QS[S.qi];

    if (S.phase === "lobby") {
      const url = joinUrl();
      let qrSvg = "";
      try {
        const qr = qrcode(0, "M");
        qr.addData(url); qr.make();
        qrSvg = qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
      } catch { qrSvg = ""; }
      const names = Object.entries(S.players)
        .map(([id, p]) => `<span class="chip">${esc(p.name)}<button class="x" data-kick="${esc(id)}" title="Remove">×</button></span>`)
        .join("");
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
        <div class="actions">
          <button id="primary" class="btn big" ${playerCount() ? "" : "disabled"}>Start quiz</button>
        </div>
        <p class="muted small">${QS.length} questions · press Space or Enter to move on</p>`;
    } else if (S.phase === "question") {
      const answered = Object.keys(S.answers[S.qi] || {}).length;
      html = `${qHeader()}
        <div class="timer" id="timer"></div>
        <h1 class="question">${esc(q.q)}</h1>
        ${qImage(q)}
        ${q.type === "choice"
          ? `<div class="opts n${q.options.length}">${q.options.map((o, i) => `<div class="opt o${i}"><b>${L[i]}</b>${esc(o)}</div>`).join("")}</div>`
          : `<p class="typehint">Type your answer on your phone</p>`}
        <div class="actions">
          <span class="count">${answered} / ${playerCount()} answered</span>
          <button id="primary" class="btn">Reveal answer</button>
        </div>`;
    } else if (S.phase === "reveal") {
      const ans = S.answers[S.qi] || {};
      let body;
      if (q.type === "choice") {
        const counts = q.options.map((_, i) => Object.values(ans).filter((a) => a.a === i).length);
        const max = Math.max(1, ...counts);
        body = `<div class="opts n${q.options.length} revealed">${q.options.map((o, i) => `
          <div class="opt o${i} ${i === q.answer ? "right" : "wrong"}">
            <b>${L[i]}</b>${esc(o)}${i === q.answer ? " ✓" : ""}
            <span class="bar" style="width:${(counts[i] / max) * 100}%"></span><span class="n">${counts[i]}</span>
          </div>`).join("")}</div>`;
      } else {
        const rows = Object.entries(S.players).map(([id, p]) => {
          const a = ans[id];
          const ok = isCorrect(S.qi, id);
          return `<button class="ans ${a ? (ok ? "right" : "wrong") : "none"}" data-toggle="${esc(id)}" ${a ? "" : "disabled"}>
            <span class="who">${esc(p.name)}</span><span class="what">${a ? esc(a.a) : "no answer"}</span><span class="mark">${a ? (ok ? "✓" : "✗") : ""}</span></button>`;
        }).join("");
        body = `<p class="answer">Answer: <b>${esc(correctText(q))}</b></p>
          <div class="answers">${rows}</div>
          <p class="muted small">Tap an answer to mark it right or wrong</p>`;
      }
      html = `${qHeader()}<h1 class="question small">${esc(q.q)}</h1>${body}
        <div class="actions"><button id="primary" class="btn">Show leaderboard</button></div>`;
    } else if (S.phase === "board") {
      const last = S.qi + 1 >= QS.length;
      html = `${qHeader()}<h1 class="title">Leaderboard</h1>${boardList(standings().slice(0, 10), true)}
        <div class="actions"><button id="primary" class="btn big">${last ? "Final results" : "Next question"}</button></div>`;
    } else if (S.phase === "final") {
      const st = standings();
      const pod = [st[1], st[0], st[2]].map((p, i) => p ? `
        <div class="pod p${[2, 1, 3][i]}"><div class="pname">${esc(p.name)}</div><div class="pscore">${p.score}</div><div class="block">${p.rank}</div></div>` : `<div class="pod empty"></div>`).join("");
      html = `<h1 class="title">Final results</h1><div class="podium">${pod}</div>
        ${st.length > 3 ? boardList(st.slice(3), false) : ""}
        <div class="actions">
          <button id="copy" class="btn ghost">Copy results</button>
          <button id="newgame" class="btn ghost">New game</button>
        </div>`;
    }

    if (S.phase !== "final" && S.phase !== "lobby") {
      html += `<div class="corner"><button id="newgame" class="link">New game</button></div>`;
    } else if (S.phase === "lobby") {
      html += `<div class="corner"><button id="newgame" class="link">New room code</button></div>`;
    }

    $app.innerHTML = html;
    tick();
  }

  function boardList(list, showMove) {
    return `<ol class="board">${list.map((p) => {
      let move = "";
      const before = S.prevRanks[p.id];
      if (showMove && before && S.qi > 0) {
        if (before > p.rank) move = `<span class="up">▲${before - p.rank}</span>`;
        else if (before < p.rank) move = `<span class="down">▼${p.rank - before}</span>`;
      }
      return `<li><span class="rank">${p.rank}</span><span class="pname">${esc(p.name)}</span>${move}<span class="pscore">${p.score}</span></li>`;
    }).join("")}</ol>`;
  }

  function tick() {
    if (S.phase !== "question") return;
    const el = document.getElementById("timer");
    const left = Math.max(0, S.endsAt - Date.now());
    if (el) {
      el.textContent = Math.ceil(left / 1000);
      el.classList.toggle("low", left < 5000);
    }
    if (left <= 0) reveal();
  }
  setInterval(tick, 250);

  // ---------- clicks & keys ----------
  let confirmNew = 0;
  $app.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t || t.disabled) return;
    if (t.dataset.kick) return kick(t.dataset.kick);
    if (t.dataset.toggle) return toggle(t.dataset.toggle);
    if (t.id === "primary") {
      if (S.phase === "lobby" || S.phase === "board") nextQuestion();
      else if (S.phase === "question") reveal();
      else if (S.phase === "reveal") board();
    } else if (t.id === "newgame") {
      // two-tap confirm so it can't be hit by accident
      if (S.phase === "lobby" && !playerCount()) return newGame();
      if (Date.now() - confirmNew < 3000) return newGame();
      confirmNew = Date.now();
      t.textContent = "Tap again to end this game";
      setTimeout(() => { if (t.isConnected) render(); }, 3000);
    } else if (t.id === "copy") {
      const text = `${QZ.title} — results\n` + standings().map((p) => `${p.rank}. ${p.name} — ${p.score}`).join("\n");
      navigator.clipboard?.writeText(text).then(() => { t.textContent = "Copied!"; }, () => { t.textContent = "Couldn't copy"; });
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") {
      const b = document.getElementById("primary");
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    }
  });

  connect();
  render();
})();
