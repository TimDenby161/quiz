// Host remote: the host's own phone. Shows the answers, who has answered,
// what's coming next, and the buttons that drive the TV (host.html).
(() => {
  const esc = Q.esc, L = Q.LETTERS;
  const $app = document.getElementById("app");
  const $conn = document.getElementById("conn");
  const p = new URLSearchParams(location.search);
  const room = (p.get("room") || "").toUpperCase(), key = p.get("key") || "";
  let h = null, gotAt = 0, last = "";

  if (!room || !key) {
    $app.innerHTML = `<div class="center"><h1 class="title">Host remote</h1><p>Open this by scanning the "📱 Host remote" code on the TV.</p></div>`;
    return;
  }

  const send = (a) => { conn.send("cmd", { key, a }); if (navigator.vibrate) navigator.vibrate(20); };
  const conn = Q.connect(room, { host: (m) => { if (m.key !== key) return; h = m.h; gotAt = Date.now(); render(); } }, (status) => {
    $conn.className = "conn " + (status === "SUBSCRIBED" ? "ok" : "bad");
    $conn.textContent = status === "SUBSCRIBED" ? "Live" : "Reconnecting…";
    if (status === "SUBSCRIBED") send("hello");
  });
  setInterval(() => send("hello"), 5000); // keeps the TV in "remote mode"

  const names = (list, cls) => list.map((n) => `<span class="chip ${cls}">${esc(n)}</span>`).join("");

  let showMissions = false;
  const seenSaid = new Set(); let alerts = []; // players who've just said they finished
  function checkClaims() {
    for (const x of h.missions || []) {
      if (!x.said || seenSaid.has(x.id)) continue;
      seenSaid.add(x.id);
      if (!x.ok) { alerts.push(x.n); if (navigator.vibrate) navigator.vibrate([80, 60, 80]); setTimeout(() => { alerts = alerts.filter((n) => n !== x.n); render(); }, 10000); }
    }
  }
  const missionList = () => h.missions?.length ? `<ul class="rmissions">${h.missions.map((x) => `<li class="${x.ok ? "ok" : ""}"><b>${esc(x.n)}</b>${esc(x.m)}${x.said ? ` <em>(says done)</em>` : ""}</li>`).join("")}</ul>` : "";
  // a button per player for the rest of the quiz: tap when they've done their mission
  const missionBar = () => h.missions?.length && !["missions", "final"].includes(h.phase) && !h.missions.every((x) => x.ok)
    ? `<div class="rmbar"><button id="mtoggle" class="rmhead">🤫 Missions ${showMissions ? "▾ hide" : "▸ show"}</button>
       <div class="rmbtns">${h.missions.map((x) => `<button class="rmb ${x.ok ? "on" : x.said ? "said" : ""}" data-m="${esc(x.id)}">${x.ok ? "✓ " : x.said ? "🔔 " : ""}${esc(x.n)}</button>`).join("")}</div></div>` : "";

  // Test sound (first round's title card): sends a test to the laptop and shows what it said back
  let testId = "", testSentAt = 0;
  function soundTestBox() {
    const mine = testId && h.testId === testId;
    let msg = `<p class="muted small">Plays a few seconds of music on the laptop.</p>`;
    if (mine && h.testResult === "ok") msg = `<p class="ok">✓ The laptop is playing a few seconds of Last Christmas. Can't hear it? Check the laptop's volume and speakers.</p>`;
    else if (mine && h.testResult === "locked") msg = `<p class="soundbad">🔇 The laptop's sound is still locked (it says "${esc(h.testState || "?")}"). Click on the quiz page on the laptop, then press Test sound again.</p>`;
    else if (testId && Date.now() - testSentAt < 6000) msg = `<p class="muted">Sent to the laptop…</p>`;
    else if (testId) msg = `<p class="soundbad">⚠️ The laptop didn't answer. Reload the host page on the laptop, then try again.</p>`;
    return `<div class="soundtest"><button id="soundtest" class="btn">🔊 Test sound</button>${msg}</div>`;
  }

  function body() {
    switch (h.phase) {
      case "lobby":
        return `<h2>${h.players.length} player${h.players.length === 1 ? "" : "s"} in</h2>
          <div class="chips">${names(h.players, "") || `<span class="muted">Nobody yet…</span>`}</div>`;
      case "round":
        return `<div class="center">${h.soundTest ? soundTestBox() : ""}<p class="muted">Round ${h.round.n} of ${h.round.of}</p><h1 class="title">${esc(h.round.title)}</h1>
          ${Q.safeImg(h.round.image) ? `<img class="roundpic" src="${esc(h.round.image)}" alt="">` : ""}
          <p>${esc(h.round.subtitle)}</p></div>`;
      case "question": case "voting": case "guess": case "reveal": {
        const progress = h.phase === "reveal" && h.scores
          ? `<h3>This question</h3><ol class="rscores">${h.scores.map((s) => `<li><span>${esc(s.n)}</span><b>${s.p > 0 ? "+" : ""}${s.p}</b></li>`).join("")}</ol>`
          : `<p class="rcount"><b>${h.done.length}</b> / ${h.done.length + h.waiting.length} answered</p>
             ${h.waiting.length ? `<p class="muted small">Still to answer</p><div class="chips">${names(h.waiting, "wait")}</div>` : `<p class="ok">Everyone's in ✓</p>`}
             ${h.done.length ? `<p class="muted small">Answered</p><div class="chips">${names(h.done, "done")}</div>` : ""}`;
        const mark = h.mark ? `<div class="ranswer"><span>Answer</span>${h.mark.labels.map((l, k) => `${esc(l)}: <b>${esc(h.mark.answers[k] || "")}</b>`).join("<br>")}</div>
          <div class="rmark">${h.mark.rows.map((r) => `<div class="rmrow"><div class="rmname"><b>${esc(r.n)}</b><span>${r.boxes.length ? `${r.pts} pts` : "…typing"}</span></div>
            ${r.boxes.map((b, k) => `<button class="rmbox ${b.ok ? "ok" : "no"}" data-mark="${esc(r.id)}:${k}"><span>${esc(h.mark.labels[k] || "")}</span>${esc(b.text) || "<em>blank</em>"}<i>${b.ok ? "✓" : "✗"}</i></button>`).join("")}</div>`).join("")}</div>
          <p class="muted small">Tap a box to switch it between ✓ and ✗.</p>` : "";
        if (h.pins) return `<p class="muted">Round ${h.round.n}: ${esc(h.round.title)} · Q${h.qn}/${h.round.count}${h.phase === "question" ? ` · <span id="rtimer"></span>` : ""}</p>
          <h2 class="rq">${esc(h.q)}</h2>${h.place ? `<div class="ranswer"><span>Answer</span>${esc(h.place)}</div>` : ""}
          <p class="rcount"><b>${h.pins.filter((x) => x.km !== null).length}</b> / ${h.pins.length} pins dropped</p>
          <ol class="rscores rkm">${h.pins.map((x, i) => `<li><span>${x.km === null ? "–" : i + 1}. ${esc(x.n)}</span><b>${x.km === null ? `<em>no pin yet</em>` : `${x.km.toLocaleString()} km${h.phase === "reveal" ? ` · +${x.p}` : ""}`}</b></li>`).join("")}</ol>`;
        if (mark) return `<p class="muted">Round ${h.round.n}: ${esc(h.round.title)} · Q${h.qn}/${h.round.count}${h.phase === "question" ? ` · <span id="rtimer"></span>` : ""}</p>
          <h2 class="rq">${esc(h.q)}</h2>${mark}`;
        return `<p class="muted">Round ${h.round.n}: ${esc(h.round.title)} · Q${h.qn}/${h.round.count}${h.phase === "question" ? ` · <span id="rtimer"></span>` : ""}</p>
          ${h.topic ? `<p class="topic">${h.qn}. ${esc(h.topic)}</p>` : ""}
          <h2 class="rq">${esc(h.q)}</h2>
          ${h.songs ? `<p class="muted small">Tap a song to play it on the TV (tap again to stop)</p><div class="rsongs">${h.songs.map((x) => `<button class="rsong ${x.on ? "on" : ""}" data-song="${x.k}">${x.on ? "🔊" : "▶"} ${esc(x.t)}${x.title ? `<small>${esc(x.title)}</small>` : ""}</button>`).join("")}</div>` : ""}
          ${progress}`;
      }
      case "challenge":
        if (h.ch.order) return `<p class="muted">⚠️ ${esc(h.ch.title)}</p><h1 class="rtitle">Put them in order</h1>
          <p class="muted small">Best at the top. ▲▼ to move, = for a draw with the person above. The TV updates as you go.</p>
          <ol class="rorder">${h.ch.order.map((x, i) => `<li><b class="rplace">${x.place}</b><span>${esc(x.n)}</span>
            ${i > 0 ? `<button class="rob ${x.tie ? "on" : ""}" data-ord="tie:${esc(x.id)}">=</button>` : `<span></span>`}
            <button class="rob" data-ord="up:${esc(x.id)}" ${i === 0 ? "disabled" : ""}>▲</button><button class="rob" data-ord="down:${esc(x.id)}" ${i === h.ch.order.length - 1 ? "disabled" : ""}>▼</button></li>`).join("")}</ol>`;
        if (h.ch.pressed) return `<p class="muted">⚠️ Physical challenge</p><h1 class="rtitle">${esc(h.ch.title)}</h1><p class="rsay">🎤 ${esc(h.ch.how)}</p>
          <p class="muted small">Got one, in order</p><ol class="rscores">${h.ch.pressed.map((n, i) => `<li><span>${i + 1}. ${esc(n)}</span></li>`).join("") || `<li class="muted">Nobody yet…</li>`}</ol>`;
        return `<p class="muted">⚠️ Physical challenge</p><h1 class="rtitle">${esc(h.ch.title)}</h1>
          <p class="rsay">🎤 ${esc(h.ch.how)}</p>${h.ch.notReady ? (h.ch.notReady.length ? `<p class="muted small">Not ready yet</p><div class="chips">${names(h.ch.notReady, "wait")}</div>` : `<p class="ok">Everyone's ready ✓</p>`) : ""}${h.ch.alive?.length && h.ch.stage !== "intro" ? `<p class="muted small">Still in</p><div class="chips">${names(h.ch.alive, "")}</div>` : ""}`;
      case "secret":
        return `<h1 class="rtitle">🤫 Secret mission</h1><p class="rsay">🎤 Tell them ONE person has just been sent a secret mission. (Really, everyone has.)</p>
          ${missionList()}`;
      case "board": case "final": case "missions":
        return `<h1 class="rtitle">${h.phase === "final" ? "Final results" : h.phase === "missions" ? "Missions" : "Leaderboard"}</h1>
          <ol class="rscores">${(h.top || []).map((s) => `<li><span>${s.r}. ${esc(s.n)}</span><b>${s.s}</b></li>`).join("")}</ol>`;
    }
    return "";
  }

  function render() {
    if (!h) { $app.innerHTML = `<div class="center"><div class="spinner"></div><p>Connecting to the TV (room ${esc(room)})…</p><p class="muted small">Keep host.html open on the laptop.</p></div>`; return; }
    checkClaims();
    const soundHtml = h.soundOff ? `<div class="ralert soundoff">🔇 <b>The TV's sound is off.</b> Click anywhere on the laptop screen once to turn it on (browsers need a click before they'll play sound).</div>` : "";
    const alertHtml = soundHtml + (alerts.length ? `<div class="ralert">🔔 <b>${alerts.map(esc).join(", ")}</b> ${alerts.length > 1 ? "say they've" : "says they've"} done their secret mission! Tap their name below if they really did.</div>` : "");
    const html = `${alertHtml}<div class="rtop"><span>📱 Host remote · Room ${esc(h.room)}</span><span>${h.players.length} playing</span></div>
      <div class="rbody ${h.missions?.length ? "withm" : ""}">${showMissions && h.phase !== "secret" ? missionList() : ""}${body()}${h.phase !== "round" && h.note ? `<p class="rnote">${esc(h.note)}</p>` : ""}
      ${h.phase !== "round" ? `<p class="rnext"><span>Up next</span>${esc(h.next || "")}</p>` : ""}</div>
      <div class="rfoot">${missionBar()}<div class="rbar">${h.phase !== "lobby" ? `<button id="back" class="btn ghost" ${h.canBack ? "" : "disabled"}>◀ Back</button>` : ""}${h.replay ? `<button id="replay" class="btn ghost">${h.phase === "reveal" ? "🔊 Again" : "▶ Play"}</button>` : ""}
      ${h.btn ? `<button id="primary" class="btn big" ${h.btnOff ? "disabled" : ""}>${esc(h.phase === "round" ? "Next ▶" : h.btn)}</button>` : ""}</div></div>`;
    if (html !== last) { $app.innerHTML = html; last = html; }
    tick();
  }
  function tick() {
    const el = document.getElementById("rtimer");
    if (el && h?.left !== undefined) el.textContent = `⏱ ${Math.ceil(Math.max(0, h.left - (Date.now() - gotAt)) / 1000)}s`;
  }
  setInterval(tick, 250);

  $app.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.id === "primary") send("primary");
    if (b.id === "replay") send("replay");
    if (b.id === "soundtest") {
      testId = Math.random().toString(36).slice(2, 8); testSentAt = Date.now();
      const id = testId;
      send("soundtest:" + id); render();
      // messages can get lost: send it again until the laptop answers
      [1500, 3000, 4500].forEach((ms) => setTimeout(() => { if (testId === id && h?.testId !== id) send("soundtest:" + id); }, ms));
      setTimeout(render, 6100);
    }
    if (b.id === "back") send("back");
    if (b.id === "mtoggle") { showMissions = !showMissions; return render(); }
    if (b.dataset.m) send("mission:" + b.dataset.m);
    if (b.dataset.mark) send("mark:" + b.dataset.mark);
    if (b.dataset.ord) send(b.dataset.ord);
    if (b.dataset.song !== undefined) send("song:" + b.dataset.song);
  });
  render();
})();
