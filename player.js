(() => {
  const $app = document.getElementById("app");
  const $conn = document.getElementById("conn");
  const esc = Q.esc, L = Q.LETTERS;

  const ID_KEY = "quizPlayerId", NAME_KEY = "quizPlayerName", ROOM_KEY = "quizPlayerRoom";
  let myId = localStorage.getItem(ID_KEY);
  if (!myId) {
    myId = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
    localStorage.setItem(ID_KEY, myId);
  }

  const params = new URLSearchParams(location.search);
  const urlRoom = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

  let room = null, name = null, conn = null;
  let st = null;              // last state from the host
  let lastStateAt = 0;
  let localEnds = 0;          // when the current question ends, by this phone's clock
  let pending = null;         // { qi, a } answer sent but not yet confirmed
  let error = "";
  let viewKey = "";

  // ---------- joining ----------
  function showJoin() {
    if (conn) { conn.close(); conn = null; }
    room = null; st = null; viewKey = "";
    $conn.className = "conn";
    $conn.textContent = "";
    const savedName = localStorage.getItem(NAME_KEY) || "";
    $app.innerHTML = `
      <h1 class="title">Join the quiz</h1>
      <form id="joinform" class="joinform" autocomplete="off">
        <label>Room code
          <input id="room" maxlength="4" autocapitalize="characters" inputmode="text" placeholder="ABCD" value="${esc(urlRoom)}" required>
        </label>
        <label>Your name
          <input id="name" maxlength="20" placeholder="Name" value="${esc(savedName)}" required>
        </label>
        ${error ? `<p class="error">${esc(error)}</p>` : ""}
        <button class="btn big" type="submit">Join</button>
      </form>`;
    const $room = document.getElementById("room"), $name = document.getElementById("name");
    (urlRoom ? $name : $room).focus();
    document.getElementById("joinform").addEventListener("submit", (e) => {
      e.preventDefault();
      const r = $room.value.toUpperCase().replace(/[^A-Z]/g, "");
      const n = $name.value.trim().replace(/\s+/g, " ");
      if (r.length !== 4) { error = "Room codes are 4 letters."; return showJoin(); }
      if (!n) return;
      join(r, n);
    });
  }

  function join(r, n) {
    error = "";
    room = r; name = n;
    localStorage.setItem(NAME_KEY, n);
    localStorage.setItem(ROOM_KEY, r);
    if (conn) conn.close();
    lastStateAt = Date.now();
    conn = Q.connect(room, { state: onState, reject: onReject }, (status) => {
      $conn.className = "conn " + (status === "SUBSCRIBED" ? "ok" : "bad");
      $conn.textContent = status === "SUBSCRIBED" ? "" : "Reconnecting…";
      if (status === "SUBSCRIBED") { sendJoin(); conn.send("hello", {}); }
    });
    renderWaiting("Joining room " + room + "…");
  }
  const sendJoin = () => conn && conn.send("join", { id: myId, name });

  function onReject({ id, reason }) {
    if (id !== myId) return;
    error = reason || "Couldn't join.";
    localStorage.removeItem(ROOM_KEY);
    showJoin();
  }

  // ---------- state from host ----------
  function onState(s) {
    if (!room || s.room !== room) return;
    lastStateAt = Date.now();
    if (s.phase === "closed") {
      error = "The host started a new game. Ask for the new room code.";
      localStorage.removeItem(ROOM_KEY);
      return showJoin();
    }
    if (st && s.qi !== st.qi) myAnswerShown = null;
    st = s;
    const me = s.players.find((p) => p.id === myId);
    if (!me) sendJoin();
    if (s.phase === "question") {
      localEnds = Date.now() + (s.remaining || 0);
      const answered = s.answered.includes(myId);
      if (answered && pending?.qi === s.qi) pending = null;
      if (!answered && pending?.qi === s.qi) conn.send("answer", { id: myId, qi: s.qi, a: pending.a }); // resend if lost
    }
    render();
  }

  // ---------- rendering ----------
  function renderWaiting(msg) {
    viewKey = "wait";
    $app.innerHTML = `<div class="center"><div class="spinner"></div><p>${esc(msg)}</p>
      <button class="link" id="leave">Change room or name</button></div>`;
  }

  let myAnswerShown = null; // what this phone sent for the current question (for display)

  function render() {
    if (!st) return;
    const me = st.players.find((p) => p.id === myId);
    if (!me) return renderWaiting("Joining room " + room + "…");

    const answered = st.phase === "question" && (st.answered.includes(myId) || pending?.qi === st.qi);
    const timeUp = st.phase === "question" && localEnds - Date.now() <= 0;
    const key = [st.phase, st.qi, answered, timeUp, st.phase === "reveal" ? JSON.stringify(st.reveal.results[myId]) : ""].join("|");

    if (key === viewKey) return updateLive(me);
    viewKey = key;

    const q = st.q;
    let html = `<div class="phead"><span>${esc(me.name)}</span><span>${me.score} pts</span></div>`;

    if (st.phase === "lobby") {
      html += `<div class="center"><h1>You're in!</h1><p class="muted">Waiting for the host to start…</p>
        <div class="chips" id="names"></div>
        <button class="link" id="leave">Change room or name</button></div>`;
    } else if (st.phase === "question") {
      html += `<div class="pq"><div class="qnum">Question ${st.qi + 1} of ${st.total}</div>
        <div class="tbar"><span id="tfill"></span></div>
        <h2 class="question">${esc(q.q)}</h2>
        ${Q.safeImg(q.image) ? `<img class="qimg" src="${esc(Q.safeImg(q.image))}" alt="">` : ""}`;
      if (answered) {
        html += `<div class="locked"><p>Answer locked in</p><p class="mine">${esc(myAnswerShown ?? "")}</p><p class="muted">Waiting for everyone else…</p></div>`;
      } else if (timeUp) {
        html += `<div class="locked"><p>Time's up!</p></div>`;
      } else if (q.type === "choice") {
        html += `<div class="popts n${q.options.length}">${q.options.map((o, i) =>
          `<button class="opt o${i}" data-a="${i}"><b>${L[i]}</b>${esc(o)}</button>`).join("")}</div>`;
      } else {
        html += `<form id="textform" class="textform" autocomplete="off">
          <input id="textans" maxlength="80" placeholder="Type your answer" enterkeyhint="send" autocapitalize="sentences">
          <button class="btn big" type="submit">Submit</button></form>`;
      }
      html += `</div>`;
    } else if (st.phase === "reveal") {
      const r = st.reveal.results[myId] || {};
      const cls = !r.answered ? "none" : r.correct ? "right" : "wrong";
      const head = !r.answered ? "No answer" : r.correct ? "Correct!" : "Not this time";
      html += `<div class="result ${cls}"><h1>${head}</h1>
        ${r.correct ? `<p class="plus">+${r.pts}</p>` : ""}
        <p>The answer was</p><p class="big">${esc(st.reveal.answerText)}</p>
        <p class="muted" id="rankline"></p></div>`;
    } else if (st.phase === "board") {
      html += `<div class="center"><p class="muted">You're in</p><h1 class="huge" id="myrank"></h1>
        <ol class="board small" id="top"></ol><p class="muted">Get ready for the next one…</p></div>`;
    } else if (st.phase === "final") {
      html += `<div class="center"><p class="muted">Final position</p><h1 class="huge" id="myrank"></h1>
        <p class="big">${me.score} points</p><ol class="board small" id="top"></ol>
        <p class="muted">Thanks for playing!</p></div>`;
    }

    $app.innerHTML = html;
    if (st.phase === "question" && !answered && !timeUp && q.type === "text") {
      document.getElementById("textans").focus();
    }
    updateLive(me);
  }

  function ord(n) { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

  // Parts of the screen that change without a full redraw (so typing isn't interrupted).
  function updateLive(me) {
    const names = document.getElementById("names");
    if (names) names.innerHTML = st.players.map((p) => `<span class="chip ${p.id === myId ? "me" : ""}">${esc(p.name)}</span>`).join("");
    const rankline = document.getElementById("rankline");
    if (rankline) rankline.textContent = `You're ${ord(me.rank)} of ${st.players.length} with ${me.score} points`;
    const myrank = document.getElementById("myrank");
    if (myrank) myrank.textContent = ord(me.rank);
    const top = document.getElementById("top");
    if (top) top.innerHTML = st.players.slice(0, 5).map((p) =>
      `<li class="${p.id === myId ? "me" : ""}"><span class="rank">${p.rank}</span><span class="pname">${esc(p.name)}</span><span class="pscore">${p.score}</span></li>`).join("");
    const ph = document.querySelector(".phead span:last-child");
    if (ph) ph.textContent = me.score + " pts";
  }

  function tick() {
    if (room && Date.now() - lastStateAt > 8000 && $conn.className.includes("ok")) {
      $conn.className = "conn bad";
      $conn.textContent = "Can't reach the host screen…";
      if (!st) renderWaiting(`Looking for room ${room}… Check the code, and that the host screen is open.`);
    } else if (room && Date.now() - lastStateAt < 3000 && $conn.textContent.startsWith("Can't")) {
      $conn.className = "conn ok"; $conn.textContent = "";
    }
    if (!st || st.phase !== "question") return;
    const fill = document.getElementById("tfill");
    const left = Math.max(0, localEnds - Date.now());
    if (fill) fill.style.width = (left / (st.q.time * 1000)) * 100 + "%";
    if (left <= 0) render();
  }
  setInterval(tick, 250);

  // ---------- answering ----------
  function submit(a, shown) {
    if (!st || st.phase !== "question") return;
    pending = { qi: st.qi, a };
    myAnswerShown = shown;
    conn.send("answer", { id: myId, qi: st.qi, a });
    if (navigator.vibrate) navigator.vibrate(30);
    render();
  }

  $app.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.id === "leave") { localStorage.removeItem(ROOM_KEY); error = ""; return showJoin(); }
    if (b.dataset.a !== undefined) {
      const i = Number(b.dataset.a);
      submit(i, `${L[i]}: ${st.q.options[i]}`);
    }
  });
  $app.addEventListener("submit", (e) => {
    if (e.target.id !== "textform") return;
    e.preventDefault();
    const v = document.getElementById("textans").value.trim();
    if (v) submit(v, v);
  });

  // Phones sleep: when the page comes back, ask the host for the latest state.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && conn) { sendJoin(); conn.send("hello", {}); }
  });

  // ---------- start ----------
  const savedRoom = localStorage.getItem(ROOM_KEY);
  const savedName = localStorage.getItem(NAME_KEY);
  if (savedName && savedRoom && (!urlRoom || urlRoom === savedRoom)) join(savedRoom, savedName); // rejoin after refresh
  else showJoin();
})();
