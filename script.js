const R = ["4", "5", "6", "7", "Q", "J", "K", "A", "2", "3"];
const S = ["♦", "♠", "♥", "♣"];
const NEXT = { 1: 3, 3: 6, 6: 9, 9: 12 };
const LAB = { 3: "TRUCO", 6: "SEIS", 9: "NOVE", 12: "DOZE" };
const STORAGE_KEYS = {
  preferences: "truco.preferences",
  stats: "truco.stats",
};
const DEFAULT_STATS = {
  handsPlayed: 0,
  gamesPlayed: 0,
  cpuWins: 0,
  cpuLosses: 0,
  pvpPlayer1Wins: 0,
  pvpPlayer2Wins: 0,
};
const CPU_LEVELS = {
  easy: { raiseThreshold: 0.82, raiseChance: 0.12, bluffChance: 0.01, responseOffset: 0.16, randomizePlay: true },
  normal: { raiseThreshold: 0.62, raiseChance: 0.35, bluffChance: 0.04, responseOffset: 0, randomizePlay: false },
  hard: { raiseThreshold: 0.53, raiseChance: 0.5, bluffChance: 0.02, responseOffset: -0.08, randomizePlay: false },
};

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const rnd = (n) => Math.floor(Math.random() * n);
const esc = (value) => value.replace(/[<>&"'`]/g, "");

let G;
let h;
let pend;
let AC;
let mute = false;
let MG;
let musicOn = true;
let musicStarted = false;
let stats = { ...DEFAULT_STATS };
let mTimer;
let mNext = 0;
let mBar = 0;

const pw = (card) => (card.cv ? -1 : card.r === h.man ? 10 + card.s : R.indexOf(card.r));
const isCpu = (player) => G.mode === "cpu" && player === 1;
const cardHTML = (card, extraClass = "", attributes = "") =>
  card.cv
    ? `<div class="card back ${extraClass}" ${attributes}></div>`
    : `<div class="card ${card.s % 2 ? "" : "r"} ${pw(card) >= 10 ? "man" : ""} ${extraClass}" ${attributes}><div class="c"><i>${card.r}</i><i>${S[card.s]}</i></div><div class="m">${S[card.s]}</div></div>`;
const BACK = { cv: true };

function readStoredValue(key) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? null : JSON.parse(value);
  } catch (error) {
    console.warn(`Não foi possível ler os dados salvos (${key}).`, error);
    return null;
  }
}

function writeStoredValue(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`Não foi possível salvar os dados (${key}).`, error);
  }
}

function loadAppState() {
  const preferences = readStoredValue(STORAGE_KEYS.preferences);
  if (preferences && typeof preferences === "object" && !Array.isArray(preferences)) {
    if (typeof preferences.playerName === "string") $("n0").value = preferences.playerName.slice(0, 12);
    if (typeof preferences.opponentName === "string") $("n1").value = preferences.opponentName.slice(0, 12);
    if (["easy", "normal", "hard"].includes(preferences.difficulty)) $("difficulty").value = preferences.difficulty;
    if (typeof preferences.musicOn === "boolean") musicOn = preferences.musicOn;
    if (typeof preferences.soundOn === "boolean") mute = !preferences.soundOn;
  }

  const savedStats = readStoredValue(STORAGE_KEYS.stats);
  if (savedStats && typeof savedStats === "object" && !Array.isArray(savedStats)) {
    for (const key of Object.keys(DEFAULT_STATS)) {
      if (Number.isSafeInteger(savedStats[key]) && savedStats[key] >= 0) stats[key] = savedStats[key];
    }
  }
  $("snd").textContent = mute ? "🔇" : "🔊";
}

function savePreferences() {
  writeStoredValue(STORAGE_KEYS.preferences, {
    playerName: $("n0").value.trim(),
    opponentName: $("n1").value.trim(),
    difficulty: $("difficulty").value,
    musicOn,
    soundOn: !mute,
  });
}

function saveStats() {
  writeStoredValue(STORAGE_KEYS.stats, stats);
}

function snd() {
  if (AC) return;
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) {
    console.warn("A reprodução de áudio não é compatível com este navegador.");
    return;
  }
  try {
    AC = new AudioContextConstructor();
  } catch (error) {
    console.warn("Não foi possível inicializar o áudio neste navegador.", error);
  }
}

const CH = [
  [110, [220, 261.63, 329.63]],
  [73.42, [293.66, 349.23, 440]],
  [82.41, [246.94, 329.63, 415.3]],
  [110, [220, 261.63, 329.63]],
];

function mnote(frequency, time, duration, type, volume) {
  const oscillator = AC.createOscillator();
  const gain = AC.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
  oscillator.connect(gain).connect(MG);
  oscillator.start(time);
  oscillator.stop(time + duration);
}

function music() {
  if (!AC || AC.state !== "running" || mTimer) return;

  musicStarted = true;
  MG = AC.createGain();
  MG.gain.value = musicOn ? 1 : 0;
  MG.connect(AC.destination);
  mNext = AC.currentTime + 0.2;

  const step = () => {
    while (mNext < AC.currentTime + 2) {
      const [bass, notes] = CH[mBar % 4];
      mnote(bass, mNext, 0.9, "triangle", 0.12);
      mnote(bass, mNext + 1.2, 0.9, "triangle", 0.1);
      [0, 1, 2, 1, 0, 1, 2, 1].forEach((note, index) =>
        mnote(notes[note], mNext + index * 0.3, 0.55, "sine", 0.05),
      );
      mBar++;
      mNext += 2.4;
    }
  };

  step();
  mTimer = setInterval(step, 500);
}

function resumeMusic() {
  snd();
  if (!AC || !musicOn) return;
  if (AC.state === "running") {
    music();
    if (MG) MG.gain.setTargetAtTime(1, AC.currentTime, 0.1);
    updateMusicControls();
    return;
  }
  AC.resume()
    .then(() => {
      if (musicOn) {
        music();
        if (MG) MG.gain.setTargetAtTime(1, AC.currentTime, 0.1);
      }
      updateMusicControls();
    })
    .catch((error) => {
      updateMusicControls();
      console.warn("Não foi possível iniciar a música de fundo.", error);
    });
}

function updateMusicControls() {
  const isPlaying = Boolean(musicOn && MG && AC && AC.state === "running");
  const actionLabel = musicOn && !musicStarted ? "Ativar música" : "Tocar música";
  const label = isPlaying ? "🎵 Pausar música" : `🎵 ${actionLabel}`;
  const ariaLabel = isPlaying ? "Pausar música de fundo" : `${actionLabel} de fundo`;
  const menuButton = $("menu-music");

  menuButton.textContent = label;
  menuButton.setAttribute("aria-label", ariaLabel);
  menuButton.setAttribute("aria-pressed", String(isPlaying));
  $("mus").style.opacity = isPlaying ? 1 : 0.45;
  $("mus").setAttribute("aria-label", ariaLabel);
  $("mus").setAttribute("aria-pressed", String(isPlaying));
  $("mus").textContent = isPlaying ? "🎵" : "🔇";
}

function toggleMusic() {
  const isPlaying = Boolean(musicOn && MG && AC && AC.state === "running");
  musicOn = !isPlaying;
  if (musicOn) resumeMusic();
  else if (MG && AC.state === "running") MG.gain.setTargetAtTime(0, AC.currentTime, 0.1);
  savePreferences();
  updateMusicControls();
}

function toggleSnd() {
  mute = !mute;
  $("snd").textContent = mute ? "🔇" : "🔊";
  savePreferences();
}

function tone(frequency, offset, duration, type = "sine", volume = 0.15, endFrequency) {
  if (!AC || mute) return;
  const oscillator = AC.createOscillator();
  const gain = AC.createGain();
  const time = AC.currentTime + offset;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, time);
  if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, time + duration);
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
  oscillator.connect(gain).connect(AC.destination);
  oscillator.start(time);
  oscillator.stop(time + duration);
}

function noise(offset, duration, volume = 0.3, frequency = 2500) {
  if (!AC || mute) return;
  const length = Math.floor(AC.sampleRate * duration);
  const buffer = AC.createBuffer(1, length, AC.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length);

  const source = AC.createBufferSource();
  const filter = AC.createBiquadFilter();
  const gain = AC.createGain();
  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.value = frequency;
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(AC.destination);
  source.start(AC.currentTime + offset);
}

const SFX = {
  card() {
    noise(0, 0.09, 0.6, 3000);
    tone(140, 0, 0.09, "triangle", 0.3, 60);
  },
  deal() {
    for (let i = 0; i < 6; i++) noise(i * 0.09, 0.06, 0.35, 3500);
  },
  knock() {
    tone(110, 0, 0.12, "square", 0.25, 60);
    tone(110, 0.16, 0.12, "square", 0.25, 60);
    tone(110, 0.32, 0.22, "square", 0.3, 50);
  },
  ok() {
    tone(523, 0, 0.12, "triangle");
    tone(784, 0.1, 0.2, "triangle");
  },
  run() {
    tone(400, 0, 0.35, "sawtooth", 0.1, 150);
  },
  trick() {
    tone(660, 0, 0.12, "triangle", 0.18);
    tone(880, 0.1, 0.2, "triangle", 0.18);
  },
  tie() {
    tone(200, 0, 0.3, "sawtooth", 0.1, 120);
  },
  hand() {
    [523, 659, 784, 1047].forEach((frequency, index) =>
      tone(frequency, index * 0.1, 0.25, "triangle", 0.2),
    );
  },
  lose() {
    [392, 330, 262].forEach((frequency, index) =>
      tone(frequency, index * 0.15, 0.3, "triangle", 0.18),
    );
  },
  win() {
    [523, 523, 523, 659, 784, 659, 784, 1047].forEach((frequency, index) =>
      tone(frequency, index * 0.13, 0.3, "square", 0.1),
    );
  },
};

function render() {
  const b = G.bot;
  const t = 1 - b;
  const hands = h.hands;
  const myTurn = pend && pend.p === b;
  const firstPlayer = h.firstPlayer;
  const currentPlayer = h.currentPlayer;
  const score = (player) =>
    `<b>${G.names[player]}</b><span>${G.score[player]}</span><div class="bar"><i data-score="${G.score[player]}"></i></div>`;

  $("hdr").innerHTML = `<div class="sc">${score(b)}</div><div class="val">A mão vale<b>${h.val}</b></div><div class="sc r">${score(t)}</div>`;
  $("turn-indicator").textContent =
    currentPlayer === undefined
      ? `Começa: ${G.names[firstPlayer]}`
      : `Começou: ${G.names[firstPlayer]} · Vez: ${G.names[currentPlayer]}`;
  $("hdr").querySelectorAll(".bar i").forEach((fill) => {
    fill.style.width = `${(Number(fill.dataset.score) / 12) * 100}%`;
  });
  $("top").innerHTML = hands[t].map(() => cardHTML(BACK)).join("");
  $("bot").innerHTML = hands[b]
    .map((card, index) => {
      const attributes = myTurn
        ? `data-play-index="${index}" role="button" tabindex="0" aria-label="Jogar carta ${card.r} de ${S[card.s]}"`
        : "";
      return cardHTML(G.show && !h.iron ? card : BACK, "", attributes);
    })
    .join("");

  const slot = (player) => (h.table[player] ? cardHTML(h.table[player], "played") : '<div class="ph"></div>');
  const pips = [0, 1, 2]
    .map((index) => {
      const winner = h.tr[index];
      return `<i class="${winner === undefined ? "" : winner < 0 ? "t" : winner === b ? "w" : "l"}"></i>`;
    })
    .join("");

  $("mid").innerHTML = `<div class="vira">${cardHTML(h.vira)}Vira<br>Manilha: ${h.man}</div><div class="pl">${slot(t)}${slot(b)}</div><div class="pips">${pips}</div>`;
  $("act").innerHTML = myTurn
    ? `${canRaise(b) ? `<button class="btn red" data-action="raise">${LAB[NEXT[h.val]]}!</button>` : ""}${h.tr.length ? `<button class="btn ${G.cover ? "on" : ""}" data-action="toggle-cover">Cobrir a carta: ${G.cover ? "sim" : "não"}</button>` : ""}`
    : "";
  $("msg").textContent = myTurn
    ? G.mode === "pvp"
      ? `Vez de ${G.names[b]}`
      : "Sua vez: escolha uma carta"
    : pend
      ? ""
      : "";
}

function toast(message, duration = 1.4) {
  const element = $("toast");
  element.textContent = message;
  element.style.setProperty("--toast-duration", `${duration}s`);
  element.classList.remove("on");
  void element.offsetWidth;
  element.classList.add("on");
}

async function shout(player, message) {
  toast(`${G.names[player]}: ${message}`, 2.6);
  if (message === "Aceito!") SFX.ok();
  else if (message === "Correu!") SFX.run();
  else SFX.knock();
  await sleep(2200);
}

function ask(title, options, subtitle = "") {
  return new Promise((resolve) => {
    const modal = $("modal");
    modal.innerHTML = `<div class="box"><h3>${title}</h3><p>${subtitle}</p>${options.map(([key, label]) => `<button class="btn" data-k="${key}">${label}</button>`).join("")}</div>`;
    modal.style.display = "grid";
    modal.onclick = (event) => {
      const key = event.target.dataset.k;
      if (key) {
        modal.style.display = "none";
        resolve(key);
      }
    };
  });
}

function showStats() {
  const modal = $("modal");
  modal.innerHTML = `<div class="box"><h3>Estatísticas</h3>
    <ul>
      <li>Mãos jogadas: ${stats.handsPlayed}</li>
      <li>Partidas concluídas: ${stats.gamesPlayed}</li>
      <li>Vitórias contra a máquina: ${stats.cpuWins}</li>
      <li>Derrotas contra a máquina: ${stats.cpuLosses}</li>
      <li>Vitórias do Jogador 1 (modo local): ${stats.pvpPlayer1Wins}</li>
      <li>Vitórias do Jogador 2 (modo local): ${stats.pvpPlayer2Wins}</li>
    </ul>
    <button class="btn mini" data-action="reset-stats">Zerar estatísticas</button>
    <button class="btn mini" data-k="close">Fechar</button>
  </div>`;
  modal.style.display = "grid";
  modal.onclick = (event) => {
    if (event.target.dataset.k === "close" || event.target === modal) modal.style.display = "none";
  };
}

async function resetStats() {
  const choice = await ask("Zerar estatísticas?", [["y", "Zerar"], ["n", "Cancelar"]]);
  if (choice !== "y") return;
  stats = { ...DEFAULT_STATS };
  saveStats();
  showStats();
}

function rules() {
  const modal = $("modal");
  modal.innerHTML = `<div class="box"><h3>Regras</h3><ul>
    <li>Baralho de 40 cartas (sem 8, 9 e 10). Da mais fraca à mais forte: 4, 5, 6, 7, Q, J, K, A, 2, 3.</li>
    <li>Vira e manilhas: vira-se uma carta; a seguinte na ordem acima é a manilha e vence todas. Entre as manilhas: ouros ♦, espadas ♠, copas ♥, paus ♣ (paus é a maior).</li>
    <li>Cada mão tem até 3 vazas e vence quem ganhar 2. Se uma vaza empatar (embuchar), vale quem ganhou a primeira; se a primeira empatou, decide a segunda; se tudo empatar, vence quem foi mão (jogou primeiro).</li>
    <li>A mão vale 1 ponto. Em sua vez você pode pedir truco (3), e quem recebe aceita, corre (o pedinte leva o valor anterior) ou aumenta para seis (6), nove (9) e doze (12). Só quem aceitou pode aumentar de volta.</li>
    <li>Cobrir: da segunda vaza em diante, a carta pode ser jogada virada; ela perde para qualquer carta aberta.</li>
    <li>Mão de onze: quem tem 11 pontos vê as cartas e decide jogar (vale 3) ou correr (o adversário ganha 1). Não há truco.</li>
    <li>Mão de ferro: se os dois têm 11, jogam sem ver as cartas, sem truco, e quem ganhar a mão vence o jogo.</li>
    <li>Vence quem chegar a 12 pontos.</li>
  </ul><button class="btn" data-k="x">Fechar</button></div>`;
  modal.style.display = "grid";
  modal.onclick = (event) => {
    if (event.target.dataset.k || event.target === modal) modal.style.display = "none";
  };
}

function quit() {
  const modal = $("quit");
  modal.innerHTML = '<div class="box"><h3>Sair da partida?</h3><p>O andamento do jogo atual será perdido.</p><button class="btn red" data-k="y">Sair</button><button class="btn" data-k="n">Continuar jogando</button></div>';
  modal.style.display = "grid";
  modal.onclick = (event) => {
    const key = event.target.dataset.k;
    if (key === "y") location.reload();
    else if (key || event.target === modal) modal.style.display = "none";
  };
}

function waitAct(player) {
  return new Promise((resolve) => {
    pend = { p: player, r: resolve };
    render();
  });
}

function act(action) {
  if (!pend) return;
  const resolve = pend.r;
  pend = null;
  resolve(action);
}

async function view(player) {
  if (G.mode === "cpu" || h.iron) {
    G.bot = G.mode === "cpu" ? 0 : player;
    G.show = true;
    render();
    return;
  }
  if (G.bot === player && G.show) {
    render();
    return;
  }
  G.show = false;
  render();
  await ask(
    `Vez de ${G.names[player]}`,
    [["ok", "Estou pronto"]],
    "Passe o aparelho e toque quando só você estiver olhando.",
  );
  G.bot = player;
  G.show = true;
  render();
}

const canRaise = (player) => !h.noRaise && h.val < 12 && (h.cr === null || h.cr === player);

function strength(player) {
  const cards = [...h.hands[player], ...(h.table[player] ? [h.table[player]] : [])];
  if (!cards.length) return 0.3;
  const values = cards.map(pw).sort((a, b) => b - a);
  const average = values.reduce((sum, value) => sum + value, 0) / values.length / 13;
  return 0.55 * (values[0] / 13) + 0.45 * average + (h.tr[0] === player ? 0.15 : h.tr[0] === 1 - player ? -0.1 : 0);
}

function cpuResp(player, value) {
  const level = CPU_LEVELS[G.difficulty] || CPU_LEVELS.normal;
  const skill = strength(player) + (Math.random() - 0.5) * 0.2;
  const threshold = { 3: 0.45, 6: 0.55, 9: 0.65, 12: 0.75 }[value] + level.responseOffset;
  if (value < 12 && skill > threshold + 0.2 && Math.random() < 0.5) return "up";
  return skill > threshold || Math.random() < 0.08 ? "ok" : "run";
}

function cpuAct(player) {
  const hand = h.hands[player];
  const level = CPU_LEVELS[G.difficulty] || CPU_LEVELS.normal;
  const skill = strength(player);
  if (
    canRaise(player) &&
    ((skill > level.raiseThreshold && Math.random() < level.raiseChance) || Math.random() < level.bluffChance)
  ) {
    return { t: "truco" };
  }

  if (level.randomizePlay) {
    return {
      t: "play",
      i: rnd(hand.length),
      cv: h.tr.length > 0 && !h.iron && Math.random() < 0.25,
    };
  }

  const opponentCard = h.table[1 - player];
  const rankedCards = hand.map((card, index) => [pw(card), index]).sort((a, b) => a[0] - b[0]);
  if (opponentCard) {
    const winner = rankedCards.find((card) => card[0] > pw(opponentCard));
    return { t: "play", i: (winner || rankedCards[0])[1], cv: !winner && h.tr.length > 0 && !h.iron };
  }
  return {
    t: "play",
    i: (h.tr.length ? rankedCards[rankedCards.length - 1] : rankedCards[Math.min(1, rankedCards.length - 1)])[1],
    cv: false,
  };
}

async function raise(player) {
  let value = NEXT[h.val];
  let caller = player;
  while (true) {
    await shout(caller, `${LAB[value]}!`);
    const opponent = 1 - caller;
    h.currentPlayer = opponent;
    render();
    let response;
    if (isCpu(opponent)) {
      await sleep(600);
      response = cpuResp(opponent, value);
    } else {
      await view(opponent);
      response = await ask(
        `${G.names[caller]} pediu ${LAB[value]}!`,
        [
          ["ok", "Aceitar"],
          ["run", "Correr"],
          ...(value < 12 ? [["up", `Aumentar para ${LAB[NEXT[value]]}`]] : []),
        ],
        `A mão passa a valer ${value}.`,
      );
    }

    if (response === "run") {
      await shout(opponent, "Correu!");
      return { fold: opponent };
    }
    h.val = value;
    if (response === "ok") {
      h.cr = opponent;
      await shout(opponent, "Aceito!");
      return null;
    }
    caller = opponent;
    value = NEXT[value];
  }
}

async function turn(player) {
  while (true) {
    h.currentPlayer = player;
    let action;
    if (isCpu(player)) {
      render();
      await sleep(800);
      action = cpuAct(player);
    } else {
      await view(player);
      action = await waitAct(player);
    }
    if (action.t === "truco") {
      const fold = await raise(player);
      if (fold) return fold;
      continue;
    }
    const card = h.hands[player].splice(action.i, 1)[0];
    card.cv = !!action.cv && h.tr.length > 0;
    h.table[player] = card;
    h.currentPlayer = 1 - player;
    G.cover = false;
    render();
    SFX.card();
    return null;
  }
}

function decide(tricks, firstPlayer) {
  const [a, b, c] = tricks;
  if (tricks.length < 2) return null;
  if (tricks.length === 2) {
    if (a >= 0 && (a === b || b === -1)) return a;
    if (a === -1 && b >= 0) return b;
    return null;
  }
  return c >= 0 ? c : a >= 0 ? a : firstPlayer;
}

async function end(winner, points, reason) {
  stats.handsPlayed++;
  saveStats();
  G.score[winner] = Math.min(12, G.score[winner] + points);
  G.show = G.mode === "cpu";
  render();
  toast(`${G.names[winner]} ganhou ${points} ponto${points > 1 ? "s" : ""}`);
  (G.mode === "cpu" && winner === 1 ? SFX.lose : SFX.hand)();
  $("msg").textContent = reason;
  await sleep(2200);
}

async function playHand() {
  const deck = [];
  R.forEach((rank) => S.forEach((_, suit) => deck.push({ r: rank, s: suit, cv: false })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  const vira = deck.pop();
  const scores = G.score;
  const firstPlayer = 1 - G.dealer;
  h = {
    hands: [deck.splice(0, 3), deck.splice(0, 3)],
    vira,
    man: R[(R.indexOf(vira.r) + 1) % 10],
    val: 1,
    cr: null,
    noRaise: false,
    iron: false,
    tr: [],
    table: [null, null],
    firstPlayer,
    currentPlayer: firstPlayer,
  };
  G.show = G.mode === "cpu";
  pend = null;
  render();
  SFX.deal();
  await sleep(600);

  if (scores[0] === 11 && scores[1] === 11) {
    h.iron = true;
    h.noRaise = true;
    G.show = false;
    render();
    toast("Mão de ferro!");
    await sleep(1400);
  } else if (scores[0] === 11 || scores[1] === 11) {
    h.noRaise = true;
    const player = scores[0] === 11 ? 0 : 1;
    let play;
    toast(`${G.names[player]} está na mão de onze`);
    await sleep(1300);
    if (isCpu(player)) {
      play = strength(player) > 0.5;
    } else {
      await view(player);
      play =
        (await ask(
          "Mão de onze",
          [
            ["y", "Jogar (vale 3)"],
            ["n", "Correr (o adversário ganha 1)"],
          ],
          "Confira suas cartas e decida.",
        )) === "y";
    }
    if (!play) return end(1 - player, 1, "Correu da mão de onze");
    h.val = 3;
    render();
  }

  let lead = firstPlayer;
  for (let trick = 0; trick < 3; trick++) {
    h.table = [null, null];
    render();
    for (const player of [lead, 1 - lead]) {
      const fold = await turn(player);
      if (fold) return end(1 - fold.fold, h.val, `${G.names[fold.fold]} correu`);
    }

    const a = pw(h.table[0]);
    const b = pw(h.table[1]);
    const winner = a > b ? 0 : b > a ? 1 : -1;
    h.tr.push(winner);
    render();
    if (winner < 0) {
      toast("Embuchou!");
      SFX.tie();
    } else {
      SFX.trick();
    }
    await sleep(1500);

    const result = decide(h.tr, firstPlayer);
    if (result !== null) return end(result, h.val, "Fim da mão");
    if (winner >= 0) lead = winner;
  }
}

async function match() {
  while (G.score[0] < 12 && G.score[1] < 12) {
    await playHand();
    G.dealer = 1 - G.dealer;
  }

  const winner = G.score[0] >= 12 ? 0 : 1;
  stats.gamesPlayed++;
  if (G.mode === "cpu") {
    if (winner === 0) stats.cpuWins++;
    else stats.cpuLosses++;
  } else if (winner === 0) {
    stats.pvpPlayer1Wins++;
  } else {
    stats.pvpPlayer2Wins++;
  }
  saveStats();
  (G.mode === "cpu" && winner === 1 ? SFX.lose : SFX.win)();
  const choice = await ask(
    `${G.names[winner]} venceu o jogo!`,
    [
      ["a", "Jogar de novo"],
      ["m", "Menu"],
    ],
    `Placar final: ${G.score[0]} x ${G.score[1]}`,
  );
  if (choice === "a") start(G.mode);
  else location.reload();
}

function start(mode) {
  snd();
  resumeMusic();
  const playerName = esc($("n0").value.trim());
  const opponentName = esc($("n1").value.trim());
  savePreferences();
  G = {
    mode,
    difficulty: $("difficulty").value,
    names: [
      playerName || (mode === "cpu" ? "Você" : "Jogador 1"),
      mode === "cpu" ? "Máquina" : opponentName || "Jogador 2",
    ],
    score: [0, 0],
    dealer: rnd(2),
    bot: 0,
    show: false,
    cover: false,
  };
  $("menu").style.display = "none";
  $("game").style.display = "flex";
  match();
}

function playCard(element) {
  act({
    t: "play",
    i: Number(element.dataset.playIndex),
    cv: G.cover,
  });
}

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const target = event.target.closest("[data-action], [data-play-index]");
  if (!target) return;

  if (target.hasAttribute("data-play-index")) {
    playCard(target);
    return;
  }

  switch (target.dataset.action) {
    case "start-cpu":
      start("cpu");
      break;
    case "start-pvp":
      start("pvp");
      break;
    case "rules":
      rules();
      break;
    case "stats":
      showStats();
      break;
    case "reset-stats":
      resetStats();
      break;
    case "quit":
      quit();
      break;
    case "toggle-music":
      toggleMusic();
      break;
    case "toggle-sound":
      toggleSnd();
      break;
    case "raise":
      act({ t: "truco" });
      break;
    case "toggle-cover":
      G.cover = !G.cover;
      render();
      break;
  }
});

["n0", "n1"].forEach((id) => {
  $(id).addEventListener("input", savePreferences);
});
$("difficulty").addEventListener("change", savePreferences);

function resumeMusicFromInteraction(event) {
  if (event.target instanceof Element && event.target.closest('[data-action="toggle-music"]')) return;
  resumeMusic();
}

document.addEventListener("pointerdown", resumeMusicFromInteraction);
document.addEventListener("keydown", resumeMusicFromInteraction);
loadAppState();
updateMusicControls();
resumeMusic();

document.addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && event.target instanceof Element) {
    const card = event.target.closest("[data-play-index]");
    if (card) {
      event.preventDefault();
      playCard(card);
    }
  }
});
