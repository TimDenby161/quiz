(() => {
  const $app = document.getElementById("app");
  const $conn = document.getElementById("conn");
  const esc = Q.esc, L = Q.LETTERS;

  const ID_KEY = "quizPlayerId", NAME_KEY = "quizPlayerName", ROOM_KEY = "quizPlayerRoom";
  let myId = localStorage.getItem(ID_KEY);
  if (!myId) {
    myId = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(ID_KEY, myId);
  }

  const params = new URLSearchParams(location.search);
  const urlRoom = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

  let room = null, name = null, conn = null;
  let st = null, lastStateAt = 0, localEnds = 0;
  let pending = null;      // { si, a } answer sent, not yet confirmed
  let pendingVote = null;  // { si, k }
  let pendingGuess = null; // { si, gi, k }
  let myShown = null;      // { si, text }
  let myText = {};         // si -> what I wrote (to spot my own anonymous answer)
  let pinDraft = null;     // [lat, lon] while choosing
  let zoomBox = null;      // [x, y, w, h] of the pin map while zoomed in (null = whole map)
  let dragDraft = null;    // { si, keys } while ordering
  let error = "", viewKey = "";
  let takenMsg = null;
  let showMission = false;  // peeking at my secret mission
  let pendingMission = false; // "I did it" sent, not yet confirmed     // { si, text } race answer already claimed by someone else

  // ---------- joining ----------
  function showJoin() {
    if (conn) { conn.close(); conn = null; }
    room = null; st = null; viewKey = "";
    $conn.className = "conn"; $conn.textContent = "";
    const savedName = localStorage.getItem(NAME_KEY) || "";
    $app.innerHTML = `
      <h1 class="title">Join the quiz 🎄</h1>
      <form id="joinform" class="joinform" autocomplete="off">
        <label>Room code<input id="room" maxlength="4" autocapitalize="characters" placeholder="ABCD" value="${esc(urlRoom)}" required></label>
        <label>Your name<input id="name" maxlength="20" placeholder="Name" value="${esc(savedName)}" required></label>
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
      if (n) join(r, n);
    });
  }

  function join(r, n) {
    error = ""; room = r; name = n;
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
  const send = (ev, p) => conn && conn.send(ev, p);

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
    if (st && s.si !== st.si) { pinDraft = null; dragDraft = null; zoomBox = null; }
    st = s;
    if (!s.players.find((p) => p.id === myId)) sendJoin();

    if (s.phase === "question" || s.phase === "voting") localEnds = Date.now() + (s.remaining || 0);
    if (s.phase === "guess") localEnds = Date.now() + (s.guess.remaining || 0);
    if (s.phase === "question" && pending?.si === s.si && s.dup?.[myId] && String(pending.a?.[0]) === s.dup[myId]) {
      takenMsg = { si: s.si, text: s.dup[myId] }; // someone beat us to it
      pending = null; viewKey = "";
    }
    if (pendingMission) {
      if (s.missionDone?.includes(myId) || !s.missions) pendingMission = false;
      else send("mission", { id: myId }); // resend if lost
    }
    if (s.phase === "question" && pending?.si === s.si) {
      if (s.answered.includes(myId)) pending = null;
      else send("answer", { id: myId, si: s.si, a: pending.a }); // resend if lost
    }
    if (s.phase === "voting" && pendingVote?.si === s.si) {
      if (s.voted.includes(myId)) pendingVote = null;
      else send("vote", { id: myId, si: s.si, k: pendingVote.k });
    }
    if (s.phase === "guess" && pendingGuess?.si === s.si && pendingGuess.gi === s.guess.gi && s.guess.stage === "guessing") {
      if (s.guess.guessed.includes(myId)) pendingGuess = null;
      else send("guess", { id: myId, si: s.si, gi: s.guess.gi, k: pendingGuess.k });
    }
    if (s.phase === "challenge" && Game.cur && Game.cur.token === s.ch.token && Game.cur.sent !== undefined && s.ch.res[myId] === undefined && s.ch.stage === "run") {
      send("chres", { id: myId, token: s.ch.token, v: Game.cur.sent });
    }
    render();
  }

  // ---------- rendering ----------
  function renderWaiting(msg) {
    viewKey = "wait";
    $app.innerHTML = `<div class="center"><div class="spinner"></div><p>${esc(msg)}</p>
      <button class="link" id="leave">Change room or name</button></div>`;
  }
  const me = () => st && st.players.find((p) => p.id === myId);
  const nameOf = (id) => st.players.find((p) => p.id === id)?.name || "?";
  const isMyEntry = () => st.phase === "guess" && myText[st.si] !== undefined && myText[st.si] === st.guess.text;

  function render() {
    if (!st) return;
    const m = me();
    if (!m) return renderWaiting("Joining room " + room + "…");

    const answered = st.phase === "question" && (st.answered.includes(myId) || pending?.si === st.si);
    const voted = st.phase === "voting" && (st.voted.includes(myId) || pendingVote?.si === st.si);
    const guessed = st.phase === "guess" && (st.guess.guessed.includes(myId) || (pendingGuess?.si === st.si && pendingGuess.gi === st.guess.gi));
    const timeUp = ["question", "voting", "guess"].includes(st.phase) && localEnds - Date.now() <= 0;
    const myMission = st.missions?.[myId], missionDone = !!st.missionDone?.includes(myId) || !!st.missionOk?.includes(myId);
    let key = [st.phase, st.si, answered, voted, timeUp, guessed, showMission, missionDone, myMission, st.topicIntro !== undefined].join("|");
    if (st.phase === "missions") key += JSON.stringify(st.missionOk);
    if (st.phase === "guess") key += `|${st.guess.gi}|${st.guess.stage}`;
    if (st.phase === "reveal") key += JSON.stringify(st.reveal.results[myId]);
    if (st.phase === "challenge") key += "|" + [st.ch.stage, st.ch.token, st.ch.alive.includes(myId), st.ch.entrants.includes(myId), st.ch.ready?.includes(myId)].join("|");

    if (key === viewKey) return updateLive(m);
    viewKey = key;

    const peek = myMission && !["lobby", "secret", "missions", "final"].includes(st.phase);
    const doneBtn = !peek ? "" : missionDone ? `<span class="mdone">✅ Mission done</span>` : `<button class="mdonebtn" id="missionquick">✅ I've done my mission</button>`;
    let html = `<div class="phead"><span>${esc(m.name)}</span>${peek ? `<button class="peek" id="missionbtn">🤫</button>` : ""}<span id="myscore">${m.score} pts</span></div>${doneBtn ? `<div class="mrow">${doneBtn}</div>` : ""}`;
    const q = st.q;
    const missionCard = () => `<div class="mission"><p class="muted">🤫 Your secret mission</p><p class="big">${esc(myMission)}</p>
      ${missionDone ? `<p class="ok">Done ✓ The host has been told.</p>` : `<button class="btn big" id="missiondone">I did it! ✅</button>`}
      <p class="muted small">Don't let anyone see your screen.</p></div>`;
    if (peek && showMission) {
      $app.innerHTML = html + missionCard() + `<button class="link" id="missionbtn">Hide it</button>`;
      return;
    }

    if (st.phase === "lobby") {
      html += `<div class="center"><h1>You're in! 🎅</h1><p class="muted">Waiting for the host to start…</p>
        <div class="chips" id="names"></div><button class="link" id="leave">Change room or name</button></div>`;
    } else if (st.phase === "round") {
      html += `<div class="center"><p class="muted">Round ${st.round.n} of ${st.round.of}</p><h1 class="title">${esc(st.round.title)}</h1>
        ${Q.safeImg(st.round.image) ? `<img class="roundpic" src="${esc(st.round.image)}" alt="">` : ""}
        <p>${esc(st.round.subtitle)}</p></div>`;
    } else if (st.phase === "question" && st.topicIntro !== undefined) {
      html += `<div class="center topicintro"><p class="muted">Question ${st.qn}</p><h1 class="title">${esc(st.topicIntro)}</h1><p class="muted">Get ready…</p></div>`;
    } else if (st.phase === "question") {
      const sitOut = q.type === "about" && q.fixed && q.target === myId;
      html += `<div class="pq ${q.type === "pin" ? "pinq" : ""}"><div class="qnum">${esc(st.round.title)} · ${st.qn}/${st.qof}</div>
        <div class="tbar"><span id="tfill"></span></div>
        ${q.topic ? `<p class="topic">${st.qn}. ${esc(q.topic)}</p>` : ""}
        <h2 class="question">${esc(q.q)}</h2>${q.type === "tension" ? `<p class="muted center-text">🎯 Aim for #10. #1–10 score 100–1000 · past 10: −500 · not on the list: −300</p>` : ""}${q.audio ? `<p class="muted center-text">🔊 Listen to the host screen</p>` : ""}${Q.picture(q)}`;
      if (sitOut) html += `<div class="locked"><p>This one's about you 😏</p><p class="muted">Sit back and watch them guess. You get 100 points for everyone who gets you right.</p></div>`;
      else if (answered) html += `<div class="locked"><p>Locked in ✓</p><p class="mine">${esc(myShown?.si === st.si ? myShown.text : "")}</p><p class="muted">Waiting for everyone else…</p></div>`;
      else if (timeUp) html += `<div class="locked"><p>Time's up! ⏰</p></div>`;
      else html += inputFor(q);
      html += `</div>`;
    } else if (st.phase === "voting") {
      html += `<div class="pq"><div class="tbar"><span id="tfill"></span></div><h2 class="question">${esc(q.q)}</h2>`;
      if (voted) html += `<div class="locked"><p>Vote cast ✓</p><p class="muted">Waiting for everyone else…</p></div>`;
      else if (timeUp) html += `<div class="locked"><p>Time's up! ⏰</p></div>`;
      else {
        const list = st.entries.filter((e) => e.k !== myId);
        html += `<p class="muted center-text">Vote for the funniest:</p><div class="votelist">${list.map((e) =>
          `<button class="voteopt" data-vk="${esc(e.k)}">${esc(e.text)}</button>`).join("") || `<p class="muted">Nothing to vote for!</p>`}</div>`;
      }
      html += `</div>`;
    } else if (st.phase === "guess") {
      const g = st.guess;
      html += `<div class="pq">${g.stage === "guessing" ? `<div class="tbar"><span id="tfill"></span></div>` : ""}
        <p class="qnum">${esc(q.q)} · ${g.gi + 1} of ${g.of}</p><div class="bigquote small">“${esc(g.text)}”</div>`;
      if (g.stage === "shown") {
        const right = g.right.includes(myId);
        html += `<div class="result ${g.author === myId ? "right" : right ? "right" : "none"}"><p>Written by</p><h1>${esc(nameOf(g.author))}</h1>
          <p>${g.author === myId ? `You fooled ${st.players.length - 1 - g.right.length} of them 😈` : right ? "You spotted it! +200" : "Not who you thought!"}</p></div>`;
      } else if (isMyEntry()) {
        html += `<div class="locked"><p>This one's YOURS 🤫</p><p class="muted">Keep a straight face. You get 100 for everyone you fool.</p></div>`;
      } else if (guessed) {
        html += `<div class="locked"><p>Guess locked in ✓</p></div>`;
      } else if (timeUp) {
        html += `<div class="locked"><p>Time's up! ⏰</p></div>`;
      } else {
        html += `<p class="muted center-text">Who wrote it?</p><div class="votelist">${st.players.filter((p) => p.id !== myId).map((p) =>
          `<button class="voteopt" data-gk="${esc(p.id)}">${esc(p.name)}</button>`).join("")}</div>`;
      }
      html += `</div>`;
    } else if (st.phase === "reveal") {
      html += revealView(q, m);
    } else if (st.phase === "secret") {
      html += myMission
        ? `<div class="center"><h1>🤫 It's YOU!</h1><p>You're the one with the secret mission. Complete it before the end of the quiz for bonus points.</p>${missionCard()}
           <p class="muted">Tap 🤫 at the top any time to see it again.</p></div>`
        : `<div class="center"><h1>🤫</h1><p>Someone has a secret mission… watch out!</p></div>`;
    } else if (st.phase === "missions") {
      const ok = st.missionOk?.includes(myId);
      html += `<div class="center"><h1>🤫 Plot twist…</h1><p>EVERYONE had a secret mission!</p>
        ${myMission ? `<div class="mission"><p class="muted">Yours was</p><p class="big">${esc(myMission)}</p>
        <p class="${ok ? "ok" : "muted"}">${ok ? `Completed! +${st.missionPts}` : "Not completed"}</p></div>` : ""}<p class="muted">Eyes on the big screen…</p></div>`;
    } else if (st.phase === "board") {
      html += `<div class="center"><p class="muted">You're in</p><h1 class="huge" id="myrank"></h1>
        <ol class="board small" id="top"></ol><p class="muted">Eyes on the big screen…</p></div>`;
    } else if (st.phase === "final") {
      html += `<div class="center"><p class="muted">Final position</p><h1 class="huge" id="myrank"></h1>
        <p class="big">${m.score} points</p><ol class="board small" id="top"></ol><p class="muted">Merry Christmas! 🎄</p></div>`;
    } else if (st.phase === "challenge") {
      html += `<div id="game"></div>`;
    }

    $app.innerHTML = html;
    if (st.phase === "challenge") Game.render();
    if (st.phase === "question") wireDrag();
    if (st.phase === "question" && !answered && !timeUp) {
      const f = $app.querySelector("input, textarea");
      if (f) f.focus();
    }
    updateLive(m);
  }

  const longOpts = (opts) => opts.some((o) => String(o).length > 16) ? " long" : "";
  const optButtons = (opts) => `<div class="popts n${opts.length}${longOpts(opts)}">${opts.map((o, i) => `<button class="opt o${i}" data-a="${i}"><b>${L[i]}</b>${esc(o)}</button>`).join("")}</div>`;

  function inputFor(q) {
    switch (q.type) {
      case "choice": return q.multi
        ? `<p class="aboutlead">Tick ALL that apply</p><div class="popts n${q.options.length}${longOpts(q.options)}">${q.options.map((o, i) => `<button class="opt o${i}" data-t="${i}"><b>${L[i]}</b>${esc(o)}</button>`).join("")}</div><button id="multisubmit" class="btn big">Submit</button>`
        : optButtons(q.options);
      case "poll": return `<p class="aboutlead">Pick the one you think MOST people will pick</p>${optButtons(q.options)}`;
      case "about": {
        const mine = q.target === myId;
        return `<p class="aboutlead">${mine ? "🫵 This one's about YOU. Pick your honest answer!" : `What did ${esc(q.person)} say?`}</p>${optButtons(q.options)}`;
      }
      case "faceoff":
        return `<div class="faceoff phone">${q.options.map((n, i) => `<button class="fo o${i}" data-a="${i}">${Q.avatar(n, "big", q.cands?.[i]?.photo)}${esc(n)}${q.faceIds?.[i] === myId ? " (you!)" : ""}</button>`).join(`<div class="vs">VS</div>`)}</div>`;
      case "tension": case "text": {
        const boxes = Array.from({ length: q.parts }, (_, i) =>
          `<input class="tans" maxlength="80" placeholder="${esc(q.labels?.[i] || (q.parts > 1 ? `Answer ${i + 1}` : "Type your answer"))}" autocapitalize="sentences" enterkeyhint="${i === q.parts - 1 ? "send" : "next"}">`).join("");
        const taken = q.type === "tension" && takenMsg?.si === st.si
          ? `<p class="error">“${esc(takenMsg.text)}” is already taken! Quick, try another 🏃</p>` : "";
        return `${taken}${q.type === "tension" ? `<p class="muted center-text" id="claimed">${st.claimed || 0} answer${st.claimed === 1 ? "" : "s"} claimed so far</p>` : ""}<form id="textform" class="textform" autocomplete="off">${boxes}<button class="btn big" type="submit">Submit</button></form>`;
      }
      case "number":
        return `<form id="numform" class="textform" autocomplete="off"><input id="numans" type="number" inputmode="decimal" step="any" placeholder="Your guess${q.unit ? ` (${esc(q.unit)})` : ""}">
          <button class="btn big" type="submit">Submit</button></form>`;
      case "funny": case "whowrote":
        return `<form id="funnyform" class="textform" autocomplete="off"><textarea id="funnyans" maxlength="140" rows="3" placeholder="${q.type === "whowrote" ? "Be honest… it's anonymous (for now)" : "Make them laugh…"}"></textarea>
          <button class="btn big" type="submit">Submit</button></form>`;
      case "vote":
        return `<div class="votelist">${(q.cands || st.players).map((p) => `<button class="voteopt" data-vp="${esc(p.id)}">${Q.avatar(p.name, "small", p.photo)}${esc(p.name)}${p.id === myId ? " (you!)" : ""}</button>`).join("")}</div>`;
      case "pin": {
        const marks = pinDraft ? [{ lat: pinDraft[0], lon: pinDraft[1], kind: "mine" }] : [];
        return `<p class="muted center-text">Pinch or ＋ to zoom, drag to move, tap to drop your pin.</p>
          <div class="mapwrap zoomable"><div id="pinmap">${Q.mapSvg(q.view, marks, zoomBox || phoneBox(q.view))}</div>
          <div class="zoombtns"><button type="button" data-zoom="in">＋</button><button type="button" data-zoom="out">－</button><button type="button" data-zoom="reset">⟲</button></div></div>
          <button class="btn big full" id="pinlock" ${pinDraft ? "" : "disabled"}>Lock in pin 📍</button>`;
      }
      case "match": {
        const keys = dragDraft?.si === st.si ? dragDraft.keys : q.right.map((r) => String(r.k));
        const byK = Object.fromEntries(q.right.map((r) => [String(r.k), r]));
        return `<div class="matchgrid fit" data-n="${q.left.length}"><div class="mcol">${q.left.map((l) => `<div class="mcell left ${q.faces ? "faceonly" : ""}">${Q.face(l.image)}<span>${esc(l.label)}</span></div>`).join("")}</div>
          <div class="mcol" id="draglist">${keys.map((k) => `<div class="mcell right drag" data-k="${esc(k)}"><span>${esc(byK[k].label)}</span><span class="grip">⠿</span></div>`).join("")}</div></div>
          <button class="btn big full" id="draglock">Lock in</button>`;
      }
      case "order": {
        const keys = dragDraft?.si === st.si ? dragDraft.keys : q.items.map((r) => String(r.k));
        const byK = Object.fromEntries(q.items.map((r) => [String(r.k), r]));
        return `<p class="muted center-text">Drag into order</p><p class="endlabel">⬆ ${esc(q.top)}</p>
          <div class="orderlist" id="draglist">${keys.map((k) => `<div class="mcell drag" data-k="${esc(k)}"><span>${esc(byK[k].label)}</span><span class="grip">⠿</span></div>`).join("")}</div>
          <p class="endlabel">⬇ ${esc(q.bottom)}</p><button class="btn big full" id="draglock">Lock in</button>`;
      }
    }
    return "";
  }

  function wireDrag() {
    const list = document.getElementById("draglist");
    if (!list) return;
    // match: drop onto a row to swap the two; order: rows slide to make room
    Q.sortable(list, (keys) => { dragDraft = { si: st.si, keys }; }, { swap: st.q?.type === "match" });
    fitMatch();
  }

  // shrink the match rows so the whole list and the Lock in button fit on one screen
  function fitMatch() {
    const g = document.querySelector(".matchgrid.fit"), btn = document.getElementById("draglock");
    if (!g || !btn) return;
    const n = Number(g.dataset.n) || 1, max = 58, min = 38;
    g.style.setProperty("--rh", max + "px");
    const over = btn.getBoundingClientRect().bottom + window.scrollY + 10 - window.innerHeight;
    if (over > 0) g.style.setProperty("--rh", Math.max(min, Math.floor(max - over / n)) + "px");
  }
  window.addEventListener("resize", fitMatch);

  function revealView(q, m) {
    const r = st.reveal, mine = r.results[myId] || {};
    const banner = (cls, h, extra = "") => `<div class="result ${cls}"><h1>${h}</h1>${mine.pts ? `<p class="plus">+${mine.pts}</p>` : ""}${mine.bonus ? `<p class="bonusnote">🔥 includes +${mine.bonus} bonus</p>` : ""}${extra}<p class="muted" id="rankline"></p></div>`;
    switch (q.type) {
      case "pin":
        return banner(mine.answered ? (mine.pts > 600 ? "right" : mine.pts > 0 ? "half" : "wrong") : "none",
          mine.answered ? `${(mine.km || 0).toLocaleString()} km away` : "No pin dropped",
          `<p>It was</p><p class="big">${esc(r.answerText)}</p><div class="mapwrap small-map">${Q.mapSvg(q.view, [{ lat: r.lat, lon: r.lon, kind: "truth" }])}</div>`);
      case "vote": {
        const iAmTop = r.top.includes(myId);
        return banner(mine.pts ? "right" : "none", iAmTop ? "It's YOU 😂" : mine.pts ? "You agreed with the crowd" : mine.answered ? "Odd one out!" : "No vote",
          `<p>The people have spoken:</p><p class="big">${esc(r.topText || "nobody")}</p>`);
      }
      case "poll": case "faceoff":
        return banner(mine.pts ? "right" : mine.answered ? "wrong" : "none", mine.pts ? "With the crowd! 🐑" : mine.answered ? "Rebel! 🦄" : "No vote",
          `<p>The majority picked</p><p class="big">${esc(r.topText || "nobody")}</p>`);
      case "funny": {
        const my = r.entries.find((e) => e.id === myId), best = r.entries[0];
        return banner(my?.votes ? "right" : "none", my ? `${my.votes} vote${my.votes === 1 ? "" : "s"}` : "No answer",
          best && best.votes ? `<p>Funniest:</p><p class="big">“${esc(best.text)}”</p><p class="muted">by ${esc(nameOf(best.id))}</p>` : "");
      }
      case "whowrote":
        return banner(mine.pts ? "right" : "none", mine.pts ? "Nice detective work" : "Zero points 🙈");
      case "number":
        return banner(mine.pts > 600 ? "right" : mine.pts > 0 ? "half" : mine.answered ? "wrong" : "none",
          mine.answered ? `You said ${esc(mine.guess)}` : "No answer", `<p>The answer was</p><p class="big">${esc(r.answerText)}</p>`);
      case "tension": {
        if (mine.pending) return `<div class="result none"><h1>👀 Watch the screen…</h1><p class="muted">You said “${esc(mine.said || "")}”</p><p>Your answer is coming up</p></div>`;
        const k = mine.rank || 0, p = mine.pts || 0;
        return `<div class="result ${!mine.answered ? "none" : p > 0 ? (k === 10 ? "right" : "half") : "wrong"}"><h1>${!mine.answered ? "No answer" : !k ? "Not on the list" : k === 10 ? "🎯 Bang on #10!" : `#${k}`}</h1>
          ${mine.answered ? `<p class="plus">${p > 0 ? "+" : ""}${p}</p>` : ""}${mine.said ? `<p class="muted">You said “${esc(mine.said)}”</p>` : ""}
          <p>Number 10 was</p><p class="big">${esc(r.answerText)}</p><p class="muted" id="rankline"></p></div>`;
      }
      case "match": case "order": {
        const n = Math.round(mine.frac * (q.type === "match" ? q.left.length : q.items.length));
        const of = q.type === "match" ? q.left.length : q.items.length;
        return banner(!mine.answered ? "none" : mine.frac === 1 ? "right" : mine.frac > 0 ? "half" : "wrong",
          mine.answered ? `${n} of ${of} right` : "No answer", `<p class="small-answer">${esc(r.answerText)}</p>`);
      }
    }
    if (q.type === "about" && r.target === myId) {
      return banner("right", q.fixed ? "Your answer" : "You picked", `<p class="big">${esc(r.answerText)}</p><p>${mine.pts / 100} people got you right</p>`);
    }
    const cls = !mine.answered ? "none" : mine.frac === 1 ? "right" : mine.frac > 0 ? "half" : "wrong";
    const head = !mine.answered ? "No answer" : mine.frac === 1 ? "Correct! 🎉" : mine.frac > 0 ? "Half right!" : "Not this time";
    return banner(cls, head, `<p>${q.type === "about" ? `${esc(q.person)} said` : "The answer was"}</p><p class="big">${esc(r.answerText)}</p>`);
  }

  function updateLive(m) {
    const names = document.getElementById("names");
    if (names) names.innerHTML = st.players.map((p) => `<span class="chip ${p.id === myId ? "me" : ""}">${esc(p.name)}</span>`).join("");
    const rankline = document.getElementById("rankline");
    if (rankline) rankline.textContent = `You're ${Q.ord(m.rank)} of ${st.players.length} with ${m.score} points`;
    const myrank = document.getElementById("myrank");
    if (myrank) myrank.textContent = Q.ord(m.rank);
    const top = document.getElementById("top");
    if (top) top.innerHTML = st.players.slice(0, 8).map((p) =>
      `<li class="${p.id === myId ? "me" : ""}"><span class="rank">${p.rank}</span><span class="pname">${esc(p.name)}</span><span class="pscore">${p.score}</span></li>`).join("");
    const cl = document.getElementById("claimed");
    if (cl) cl.textContent = `${st.claimed || 0} answer${st.claimed === 1 ? "" : "s"} claimed so far`;
    const sc = document.getElementById("myscore");
    if (sc) sc.textContent = m.score + " pts";
  }

  function tick() {
    if (room && Date.now() - lastStateAt > 8000 && $conn.className.includes("ok")) {
      $conn.className = "conn bad";
      $conn.textContent = "Can't reach the host screen…";
      if (!st) renderWaiting(`Looking for room ${room}… Check the code, and that the host screen is open.`);
    } else if (room && Date.now() - lastStateAt < 3000 && $conn.textContent.startsWith("Can't")) {
      $conn.className = "conn ok"; $conn.textContent = "";
    }
    if (!st || !["question", "voting", "guess"].includes(st.phase)) return;
    if (st.phase === "guess" && st.guess.stage !== "guessing") return;
    const fill = document.getElementById("tfill");
    const total = (st.phase === "voting" ? st.q.voteTime : st.phase === "guess" ? st.guess.time : st.q.time) * 1000;
    const left = Math.max(0, localEnds - Date.now());
    if (fill) fill.style.width = (left / total) * 100 + "%";
    if (left <= 0) render();
  }
  setInterval(tick, 250);

  // ---------- answering ----------
  function submit(a, shown) {
    if (!st || st.phase !== "question") return;
    pending = { si: st.si, a };
    myShown = { si: st.si, text: shown };
    send("answer", { id: myId, si: st.si, a });
    if (navigator.vibrate) navigator.vibrate(30);
    render();
  }

  $app.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.id === "missionbtn") { showMission = !showMission; return render(); }
    if (b.id === "missionquick") { // two taps, so nobody sends it by accident
      if (Date.now() - (+b.dataset.armed || 0) < 3000) { pendingMission = true; send("mission", { id: myId }); if (navigator.vibrate) navigator.vibrate(30); b.textContent = "Sending…"; b.disabled = true; return; }
      b.dataset.armed = Date.now(); b.textContent = "Tap again to confirm ✅";
      setTimeout(() => { if (b.isConnected && !b.disabled) b.textContent = "✅ I've done my mission"; }, 3000);
      return;
    }
    if (b.id === "missiondone") { pendingMission = true; send("mission", { id: myId }); if (navigator.vibrate) navigator.vibrate(30); showMission = false; return; }
    if (b.id === "leave") { localStorage.removeItem(ROOM_KEY); error = ""; return showJoin(); }
    if (b.dataset.t !== undefined) { b.classList.toggle("on"); return; }
    if (b.id === "multisubmit") {
      const picks = [...$app.querySelectorAll("[data-t].on")].map((x) => Number(x.dataset.t));
      if (!picks.length) return;
      return submit(picks, picks.map((i) => `${L[i]}: ${st.q.options[i]}`).join(" · "));
    }
    if (b.dataset.a !== undefined) { const i = Number(b.dataset.a); return submit(i, st.q.type === "faceoff" ? st.q.options[i] : `${L[i]}: ${st.q.options[i]}`); }
    if (b.dataset.vp) return submit(b.dataset.vp, st.q.cands?.find((c) => c.id === b.dataset.vp)?.name || nameOf(b.dataset.vp));
    if (b.dataset.vk) {
      pendingVote = { si: st.si, k: b.dataset.vk };
      send("vote", { id: myId, si: st.si, k: b.dataset.vk });
      return render();
    }
    if (b.dataset.gk) {
      pendingGuess = { si: st.si, gi: st.guess.gi, k: b.dataset.gk };
      send("guess", { id: myId, si: st.si, gi: st.guess.gi, k: b.dataset.gk });
      return render();
    }
    if (b.id === "pinlock" && pinDraft) return submit(pinDraft, "📍 Pin dropped");
    if (b.id === "draglock") {
      const keys = [...document.querySelectorAll("#draglist [data-k]")].map((x) => Number(x.dataset.k));
      const labels = [...document.querySelectorAll("#draglist [data-k] span:first-of-type")].map((x) => x.textContent);
      return submit(keys, labels.join(", "));
    }
  });
  // ---- pin map: pinch / buttons / wheel to zoom, drag to move, tap to drop the pin ----
  // the phone map is nearly square (extra sea above and below), so it's big enough to zoom into
  function phoneBox(view) {
    const [x, y, w, h] = Q.mapBox(view), H = Math.max(h, w * 0.85);
    return [x, y - (H - h) / 2, w, H];
  }
  // The map is only built once. Zooming and panning change its viewBox; during a pinch or drag the
  // drawn map is just stretched/slid with a CSS transform (smooth on phones) and committed on release.
  const toMap = (svg, cx, cy) => { const p = svg.createSVGPoint(); p.x = cx; p.y = cy; return p.matrixTransform(svg.getScreenCTM().inverse()); };
  const mapEl = () => document.querySelector("#pinmap svg");
  const curBox = () => zoomBox || phoneBox(st.q.view);
  function clampBox([x, y, w, h]) {
    const full = phoneBox(st.q.view);
    w = Math.min(full[2], Math.max(full[2] / 16, w)); h = w * (full[3] / full[2]);
    x = Math.min(full[0] + full[2] - w, Math.max(full[0], x));
    y = Math.min(full[1] + full[3] - h, Math.max(full[1], y));
    return [x, y, w, h];
  }
  function setView(box) { // show this part of the map (no rebuild); pins keep their size on screen
    const svg = mapEl(), full = phoneBox(st.q.view);
    zoomBox = box[2] >= full[2] - 1e-6 ? null : box;
    if (!svg) return;
    svg.style.transform = "";
    svg.setAttribute("viewBox", (zoomBox || full).join(" "));
    const r = (zoomBox || full)[2] / 55;
    svg.querySelectorAll(".mpin circle").forEach((c) => c.setAttribute("r", r * 0.8));
  }
  // zoom by f (>1 = in) around a point in map units
  function zoomAt(f, px, py) {
    const [x, y, w, h] = curBox(), nw = w / f, nh = nw * (h / w);
    if (px === undefined) { px = x + w / 2; py = y + h / 2; }
    setView(clampBox([px - (px - x) * (nw / w), py - (py - y) * (nh / h), nw, nh]));
  }
  // while a finger is down: show `target` by transforming the map as it was drawn at `base`
  let frame = 0, pendingView = null;
  function preview(g, target) {
    g.target = target; pendingView = g;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const svg = mapEl(), p = pendingView;
      if (!svg || !p?.target) return;
      const [bx, by, bw, bh] = p.base, [tx, ty, tw] = p.target, s = bw / tw;
      svg.style.transform = `translate(${-s * (tx - bx) / bw * p.rect.width}px, ${-s * (ty - by) / bh * p.rect.height}px) scale(${s})`;
    });
  }
  function commit(g) { if (g?.target) { if (frame) { cancelAnimationFrame(frame); frame = 0; } setView(g.target); g.target = null; } }
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  function beginGesture(g) { // (re)start measuring from the map as it is now
    const svg = mapEl();
    g.base = curBox(); g.rect = svg.getBoundingClientRect(); g.target = null;
    const pts = [...touches.values()];
    if (pts.length >= 2) {
      g.dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const m = mid(pts[0], pts[1]);
      g.anchor = { x: g.base[0] + (m.x - g.rect.left) / g.rect.width * g.base[2], y: g.base[1] + (m.y - g.rect.top) / g.rect.height * g.base[3] };
    } else g.from = pts[0];
  }
  const touches = new Map(); let gesture = null;
  $app.addEventListener("pointerdown", (e) => {
    const svg = e.target.closest("#pinmap svg");
    if (!svg) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 1) gesture = { moved: false, pinch: false, start: { x: e.clientX, y: e.clientY } };
    else if (gesture) { gesture.pinch = true; commit(gesture); }
    if (gesture) beginGesture(gesture);
  });
  $app.addEventListener("pointermove", (e) => {
    if (!touches.has(e.pointerId) || !gesture) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture, [bx, by, bw, bh] = g.base, R = g.rect;
    if (touches.size >= 2) { // pinch: the spot between the fingers stays under them
      const pts = [...touches.values()], d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), m = mid(pts[0], pts[1]);
      const w = bw * g.dist / Math.max(1, d), h = w * (bh / bw);
      preview(g, clampBox([g.anchor.x - (m.x - R.left) / R.width * w, g.anchor.y - (m.y - R.top) / R.height * h, w, h]));
    } else {
      const now = touches.get(e.pointerId);
      if (Math.hypot(now.x - g.start.x, now.y - g.start.y) > 8) g.moved = true;
      if (g.moved && zoomBox) preview(g, clampBox([bx - (now.x - g.from.x) / R.width * bw, by - (now.y - g.from.y) / R.height * bh, bw, bh]));
    }
  });
  const endTouch = (e) => {
    if (!touches.has(e.pointerId)) return;
    touches.delete(e.pointerId);
    if (!gesture) return;
    commit(gesture);
    if (touches.size) return beginGesture(gesture); // one finger still down: carry on dragging from here
    const g = gesture; gesture = null;
    const svg = mapEl();
    if (e.type !== "pointerup" || g.moved || g.pinch || !svg || !st?.q) return;
    pinDraft = Q.mapPoint(svg, e.clientX, e.clientY, st.q.view); // a plain tap: drop the pin
    const p = toMap(svg, e.clientX, e.clientY), r = curBox()[2] / 55;
    let pin = svg.querySelector(".mpin.mine");
    if (!pin) { pin = document.createElementNS("http://www.w3.org/2000/svg", "g"); pin.setAttribute("class", "mpin mine"); pin.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "circle")); svg.appendChild(pin); }
    const c = pin.querySelector("circle");
    c.setAttribute("cx", p.x); c.setAttribute("cy", p.y); c.setAttribute("r", r * 0.8);
    const lock = document.getElementById("pinlock");
    if (lock) lock.disabled = false;
  };
  $app.addEventListener("pointerup", endTouch);
  $app.addEventListener("pointercancel", endTouch);
  $app.addEventListener("wheel", (e) => {
    const svg = e.target.closest("#pinmap svg");
    if (!svg) return;
    e.preventDefault();
    const p = toMap(svg, e.clientX, e.clientY);
    zoomAt(e.deltaY < 0 ? 1.25 : 0.8, p.x, p.y);
  }, { passive: false });
  $app.addEventListener("click", (e) => {
    const z = e.target.closest("[data-zoom]");
    if (!z || !st?.q) return;
    if (z.dataset.zoom === "reset") setView(phoneBox(st.q.view)); else zoomAt(z.dataset.zoom === "in" ? 2 : 0.5);
  });
  $app.addEventListener("submit", (e) => {
    e.preventDefault();
    if (e.target.id === "textform") {
      const vals = [...e.target.querySelectorAll(".tans")].map((i) => i.value.trim());
      if (vals.some(Boolean)) submit(vals, vals.filter(Boolean).join(" / "));
    }
    if (e.target.id === "numform") {
      const v = document.getElementById("numans").value.trim();
      if (v !== "" && Number.isFinite(Number(v))) submit(Number(v), v);
    }
    if (e.target.id === "funnyform") {
      const v = document.getElementById("funnyans").value.trim();
      if (v) { myText[st.si] = v.slice(0, 140); submit(v, v); }
    }
  });
  // Enter in the first of two answer boxes jumps to the next box
  $app.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !e.target.classList.contains("tans")) return;
    const boxes = [...$app.querySelectorAll(".tans")];
    const i = boxes.indexOf(e.target);
    if (i < boxes.length - 1) { e.preventDefault(); boxes[i + 1].focus(); }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && conn) { sendJoin(); conn.send("hello", {}); }
  });

  // =====================================================================
  //  Physical challenge mini-games (run on the phone, timed locally)
  // =====================================================================
  const Game = (() => {
    let cur = null;
    let raf = 0, motionOn = false, micStream = null, analyser = null;
    const now = () => performance.now();
    const $g = () => document.getElementById("game");

    function stopLoop() { cancelAnimationFrame(raf); raf = 0; }
    function fmt(type, v) {
      if (v === undefined || v === null) return "";
      return { reaction: v === -1 ? "Too early!" : `${v} ms`, tapfrenzy: `${v} taps`, shake: `${v} power`, stopclock: `${(v / 1000).toFixed(2)} s`, shout: `${v} loudness` }[type] ?? "Done!";
    }
    function report(v) {
      if (!cur || cur.sent !== undefined) return;
      cur.sent = v;
      send("chres", { id: myId, token: cur.token, v });
      if (navigator.vibrate) navigator.vibrate(60);
      stopLoop();
      const g = $g();
      if (g) g.innerHTML = cur.type === "task"
        ? `<div class="gcenter"><h1>Done! ✅</h1><p class="muted">The host will judge everyone at the end.</p></div>`
        : `<div class="gcenter"><h1>Done!</h1><p class="big">${esc(fmt(cur.type, v))}</p><p class="muted">Waiting for the others…</p></div>`;
    }

    async function enableMotion() {
      try {
        if (typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function") {
          motionOn = (await DeviceMotionEvent.requestPermission()) === "granted";
        } else motionOn = "ondevicemotion" in window;
      } catch { motionOn = false; }
      render();
    }
    async function enableMic() {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        const c = new (window.AudioContext || window.webkitAudioContext)();
        const src = c.createMediaStreamSource(micStream);
        analyser = c.createAnalyser();
        analyser.fftSize = 1024;
        src.connect(analyser);
      } catch { micStream = null; analyser = null; }
      render();
    }
    function releaseMic() {
      if (micStream) micStream.getTracks().forEach((t) => t.stop());
      micStream = null; analyser = null;
    }

    function render() {
      const ch = st.ch, g = $g();
      if (!g) return;
      const amIn = ch.entrants.includes(myId), alive = ch.alive.includes(myId);
      const title = `<div class="chbanner small">⚠️ PHYSICAL CHALLENGE ⚠️</div><h1 class="title">${esc(ch.title)}</h1>`;

      if (ch.stage !== "run") stopLoop();
      if (ch.stage === "done") releaseMic();

      if (!amIn) { g.innerHTML = `${title}<div class="gcenter"><p>You joined after this one started. Watch the screen! 👀</p></div>`; return; }

      if (ch.stage === "intro") {
        let need = "";
        if (ch.needs === "mic") need = micStream ? `<p class="ok">Microphone on ✓</p>` : `<button class="btn big" id="g-mic">🎤 Turn on microphone</button>`;
        if (ch.needs === "motion") need = motionOn ? `<p class="ok">Motion sensor on ✓</p>` : `<button class="btn big" id="g-motion">📳 Turn on motion</button>`;
        const ready = ch.ready?.includes(myId)
          ? `<p class="ok">Ready ✓</p><p class="muted">Waiting for everyone else…</p>`
          : `<button class="btn big" id="g-ready">I'm ready! 🙋</button>`;
        g.innerHTML = `${title}<p class="sub">${esc(ch.how)}</p><div class="gcenter">${need}${ready}</div>`;
        return;
      }
      if (ch.stage === "run") {
        if (!alive) { g.innerHTML = `${title}<div class="gcenter"><h1>You're out 💀</h1><p>Watch the others suffer.</p></div>`; return; }
        if (!cur || cur.token !== ch.token) {
          cur = { token: ch.token, type: ch.type, t0: now() - ch.elapsed, delay: ch.delay };
          start();
        } else if (cur.sent !== undefined) {
          g.innerHTML = `<div class="gcenter"><h1>Done!</h1><p class="big">${esc(fmt(cur.type, cur.sent))}</p><p class="muted">Waiting for the others…</p></div>`;
        } else start();
        return;
      }
      if (ch.stage === "judge") {
        g.innerHTML = `${title}<div class="gcenter"><h1>⚖️</h1><p class="big">The host is judging…</p><p class="muted">Bribes accepted. Probably.</p></div>`;
        return;
      }
      if (ch.stage === "roundover") {
        const out = ch.lastOut.includes(myId);
        const v = ch.res[myId];
        g.innerHTML = `${title}<div class="gcenter ${out ? "bad" : "good"}">
          <h1>${!alive && !out ? "You're out 💀" : out ? "You're OUT! 💀" : "You're through! 🎉"}</h1>
          ${v !== undefined ? `<p class="big">${esc(fmt(ch.type, v))}</p>` : ""}
          <p class="muted">${ch.alive.length} left: get ready for round ${ch.round + 1}</p></div>`;
        return;
      }
      if (ch.stage === "done") {
        const r = (ch.ranking || []).find((x) => x.id === myId);
        g.innerHTML = `${title}<div class="gcenter"><p class="muted">You came</p><h1 class="huge">${r ? Q.ord(r.place) : "—"}</h1>
          ${r ? `<p class="plus">+${r.pts}</p>` : ""}</div>`;
      }
    }

    function start() {
      const g = $g();
      stopLoop();
      const c = cur;
      if (c.type === "reaction") {
        const green = c.t0 + c.delay;
        g.innerHTML = `<div class="tapzone red" id="zone"><p>Wait for GREEN…</p></div>`;
        const zone = document.getElementById("zone");
        let shownAt = 0;
        const loop = () => {
          if (now() >= green && !shownAt) { shownAt = now(); zone.className = "tapzone green"; zone.innerHTML = "<p>TAP!</p>"; }
          if (shownAt && now() - shownAt > 3000) return;
          raf = requestAnimationFrame(loop);
        };
        loop();
        zone.addEventListener("pointerdown", (e) => { e.preventDefault(); report(shownAt ? Math.round(now() - shownAt) : -1); }, { once: true });
        return;
      }
      if (c.type === "tapfrenzy") {
        const go = c.t0 + 3000, end = go + 5000;
        let taps = 0;
        g.innerHTML = `<div class="tapzone" id="zone"><p id="zt">3</p><p class="small" id="zc"></p></div>`;
        const zone = document.getElementById("zone"), zt = document.getElementById("zt"), zc = document.getElementById("zc");
        zone.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          const t = now();
          if (t >= go && t < end) { taps++; zc.textContent = taps; zone.classList.add("pulse"); setTimeout(() => zone.classList.remove("pulse"), 60); }
        });
        const loop = () => {
          const t = now();
          if (t < go) zt.textContent = Math.ceil((go - t) / 1000);
          else if (t < end) { zone.className = "tapzone green"; zt.textContent = `TAP! ${((end - t) / 1000).toFixed(1)}`; }
          else return report(taps);
          raf = requestAnimationFrame(loop);
        };
        loop();
        return;
      }
      if (c.type === "shake") {
        const go = c.t0 + 3000, end = go + 6000;
        let power = 0, prev = null;
        g.innerHTML = `<div class="gcenter"><h1 id="zt">3</h1><div class="meter"><span id="zm"></span></div><p class="big" id="zc"></p>
          ${motionOn ? "" : `<p class="warn">No motion sensor. Did you tap “Turn on motion”?</p>`}</div>`;
        const zt = document.getElementById("zt"), zm = document.getElementById("zm"), zc = document.getElementById("zc");
        const onMotion = (ev) => {
          const t = now();
          if (t < go || t > end) return;
          const a = ev.accelerationIncludingGravity || ev.acceleration;
          if (!a || a.x === null) return;
          if (prev) power += Math.hypot(a.x - prev.x, a.y - prev.y, a.z - prev.z);
          prev = { x: a.x, y: a.y, z: a.z };
        };
        window.addEventListener("devicemotion", onMotion);
        const loop = () => {
          const t = now(), score = Math.round(power / 10);
          if (t < go) zt.textContent = Math.ceil((go - t) / 1000);
          else if (t < end) { zt.textContent = "SHAKE!!!"; zc.textContent = score; zm.style.width = Math.min(100, score / 8) + "%"; }
          else { window.removeEventListener("devicemotion", onMotion); return report(score); }
          raf = requestAnimationFrame(loop);
        };
        loop();
        return;
      }
      if (c.type === "stopclock") {
        const go = c.t0 + 2000;
        g.innerHTML = `<div class="gcenter"><p class="muted">Stop at exactly 10.00</p><h1 class="clock" id="zt">Ready…</h1>
          <button class="btn big stopbtn" id="zstop">STOP</button></div>`;
        const zt = document.getElementById("zt");
        document.getElementById("zstop").addEventListener("pointerdown", (e) => { e.preventDefault(); if (now() >= go) report(Math.round(now() - go)); });
        const loop = () => {
          const t = now() - go;
          if (t < 0) zt.textContent = "Ready…";
          else if (t < 3000) zt.textContent = (t / 1000).toFixed(2);
          else if (t < 20000) zt.textContent = "??.??";
          else return report(20000);
          raf = requestAnimationFrame(loop);
        };
        loop();
        return;
      }
      if (c.type === "shout") {
        const go = c.t0 + 3000, end = go + 3000;
        let peak = 0;
        const buf = new Float32Array(1024);
        g.innerHTML = `<div class="gcenter"><h1 id="zt">3</h1><div class="meter tall"><span id="zm"></span></div><p class="big" id="zc"></p>
          ${analyser ? "" : `<p class="warn">Microphone is off. Did you tap “Turn on microphone”?</p>`}</div>`;
        const zt = document.getElementById("zt"), zm = document.getElementById("zm"), zc = document.getElementById("zc");
        const loop = () => {
          const t = now();
          let level = 0;
          if (analyser) {
            analyser.getFloatTimeDomainData(buf);
            let s = 0;
            for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
            level = Math.max(0, Math.round(20 * Math.log10(Math.sqrt(s / buf.length) + 1e-9) + 100));
          }
          if (t < go) zt.textContent = Math.ceil((go - t) / 1000);
          else if (t < end) { zt.textContent = "SHOUT!!!"; peak = Math.max(peak, level); zc.textContent = peak; zm.style.width = Math.min(100, level) + "%"; }
          else return report(peak);
          raf = requestAnimationFrame(loop);
        };
        loop();
        return;
      }
      // task: do it in the room; optional "done" button for races
      const ch = st.ch;
      g.innerHTML = `<div class="chbanner small">⚠️ TASK ⚠️</div><div class="gcenter"><p class="big">${esc(ch.how)}</p>
        ${ch.time ? `<p class="muted">You have ${ch.time} seconds</p>` : ""}
        ${ch.race ? `<button class="btn big gotit" id="zgot">${esc(ch.button || "DONE!")}</button><p class="muted small">Only press when you've actually done it. The host is watching. 👀</p>`
          : `<p class="muted">Go go go! The host will judge everyone at the end.</p>`}</div>`;
      const b = document.getElementById("zgot");
      if (b) b.addEventListener("click", () => report(1));
    }

    $app.addEventListener("click", (e) => {
      if (e.target.closest("#g-motion")) enableMotion();
      if (e.target.closest("#g-mic")) enableMic();
      if (e.target.closest("#g-ready")) { send("chready", { id: myId }); e.target.closest("#g-ready").disabled = true; }
    });

    return { render, get cur() { return cur; } };
  })();

  // ---------- start ----------
  const savedRoom = localStorage.getItem(ROOM_KEY);
  const savedName = localStorage.getItem(NAME_KEY);
  if (savedName && savedRoom && (!urlRoom || urlRoom === savedRoom)) join(savedRoom, savedName);
  else showJoin();
})();
