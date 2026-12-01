'use strict';

/* ================= Costanti ================= */

const STORAGE_KEY = 'directionTrainer.v1';

const OPS = {
  right90:  { delta:   90, label: '90° DESTRA',      short: '↻90',  arrow: '↻' },
  left90:   { delta:  -90, label: '90° SINISTRA',    short: '↺90',  arrow: '↺' },
  r180:     { delta:  180, label: '180° INVERSIONE', short: '⇅180', arrow: '⇅' },
  right270: { delta:  270, label: '270° DESTRA',     short: '↻270', arrow: '↻' },
  left270:  { delta: -270, label: '270° SINISTRA',   short: '↺270', arrow: '↺' },
};

const MODE_LABEL = { runway: 'Piste', heading: 'Prue' };
const DIFF = {
  easy:   { label: 'Facile',    options: 3, mult: 1 },
  medium: { label: 'Medio',     options: 5, mult: 1.5 },
  hard:   { label: 'Difficile', options: 0, mult: 2.5 }, // 0 = tastierino
};
const TIMER_LABEL = { none: 'Libero', perQuestion: 'A tempo', blitz: 'Blitz' };

const DEFAULTS = {
  settings: {
    mode: 'runway',
    difficulty: 'easy',
    timer: 'none',
    sessionLength: 20,
    questionTime: 5,
    blitzTime: 60,
    feedbackDelay: 600,
    runwaySuffix: true,
    headingStep: 10,
    ops: { right90: true, left90: true, r180: true, right270: false, left270: false },
    sound: true,
    vibrate: true,
  },
  best: {},     // chiave "mode|difficulty|timer" -> sessione migliore
  history: [],  // sessioni più recenti in testa
};

/* ================= Persistenza ================= */

function loadStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!raw) return structuredClone(DEFAULTS);
    return {
      settings: {
        ...DEFAULTS.settings,
        ...raw.settings,
        ops: { ...DEFAULTS.settings.ops, ...(raw.settings && raw.settings.ops) },
      },
      best: raw.best || {},
      history: raw.history || [],
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

let store = loadStore();
let S = store.settings;

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch { /* storage pieno o bloccato */ }
}

/* ================= Utility ================= */

const $ = sel => document.querySelector(sel);
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const pad = (n, len) => String(n).padStart(len, '0');
const norm360 = x => { const v = ((x % 360) + 360) % 360; return v === 0 ? 360 : v; };
const bestKey = (m, d, t) => `${m}|${d}|${t}`;
const fmtSec = ms => (ms / 1000).toFixed(2) + ' s';
const fmtDate = ts => new Date(ts).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getPath(obj, path) { return path.split('.').reduce((o, k) => o && o[k], obj); }
function setPath(obj, path, val) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => o[k], obj)[last] = val;
}

/* ================= Generazione domande ================= */

// Risposta corretta + distrattori (in ordine di priorità, poi riempie con gen())
function buildOptions(answer, wrong, count, gen) {
  const set = new Set();
  for (const w of wrong) {
    if (set.size >= count - 1) break;
    if (w !== answer) set.add(w);
  }
  let guard = 0;
  while (set.size < count - 1 && guard++ < 200) {
    const w = gen();
    if (w !== answer) set.add(w);
  }
  return shuffle([answer, ...set]);
}

function makeRunwayQuestion(count) {
  const n = rand(1, 36);
  const suf = S.runwaySuffix && Math.random() < 0.5 ? pick(['L', 'C', 'R']) : '';
  const recip = n > 18 ? n - 18 : n + 18;
  const rsuf = { L: 'R', R: 'L', C: 'C', '': '' }[suf];
  const answer = pad(recip, 2) + rsuf;

  const q = {
    label: 'PISTA',
    prompt: pad(n, 2) + suf,
    opHtml: '',
    hint: 'Pista opposta?',
    answer,
    maxDigits: 2,
    needsSuffix: !!suf,
    fullPrompt: 'RWY ' + pad(n, 2) + suf,
    check: v => {
      const m = /^(\d{1,2})([LCR]?)$/.exec(v);
      return !!m && parseInt(m[1], 10) === recip && m[2] === rsuf;
    },
  };

  if (count) {
    // Errore tipico: numero giusto ma suffisso non invertito
    const strong = (suf === 'L' || suf === 'R') ? [pad(recip, 2) + suf] : [];
    const nums = [recip + 1, recip - 1, recip + 2, recip - 2, recip + 10, recip - 10, n, n + 20, n - 20, n + 16, n - 16]
      .filter(x => x >= 1 && x <= 36 && x !== recip);
    const wrong = [...strong, ...shuffle(nums).map(x => pad(x, 2) + rsuf)];
    q.options = buildOptions(answer, wrong, count, () => pad(rand(1, 36), 2) + rsuf);
  }
  return q;
}

function makeHeadingQuestion(count) {
  const step = Number(S.headingStep) || 10;
  const h = rand(1, 360 / step) * step;
  const enabled = Object.keys(OPS).filter(k => S.ops[k]);
  const opKey = pick(enabled.length ? enabled : ['right90']);
  const op = OPS[opKey];
  const ans = norm360(h + op.delta);
  const answer = pad(ans, 3);

  const q = {
    label: 'PRUA',
    prompt: pad(h, 3),
    opKey,
    opHtml: `<span class="op-arrow">${op.arrow}</span>${op.label}`,
    hint: 'Nuova prua?',
    answer,
    maxDigits: 3,
    needsSuffix: false,
    fullPrompt: `${pad(h, 3)} ${op.short}`,
    check: v => {
      let x = parseInt(v, 10);
      if (Number.isNaN(x)) return false;
      if (x === 0) x = 360;
      return x === ans;
    },
  };

  if (count) {
    const strong = [];
    if (op.delta % 180 !== 0) strong.push(norm360(h - op.delta)); // direzione sbagliata
    const others = [ans + 10, ans - 10, ans + 20, ans - 20, ans + 100, ans - 100, h];
    if (Math.abs(op.delta) !== 180) others.push(h + 180);
    if (step < 10) others.push(ans + step, ans - step);
    const wrong = [...strong, ...shuffle(others)].map(x => pad(norm360(x), 3));
    q.options = buildOptions(answer, wrong, count, () => pad(norm360(ans + rand(1, 35) * 10), 3));
  }
  return q;
}

/* ================= Audio / vibrazione ================= */

let actx = null;
function beep(ok) {
  if (!S.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    const dur = ok ? 0.12 : 0.3;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = ok ? 'sine' : 'square';
    o.frequency.value = ok ? 880 : 180;
    g.gain.setValueAtTime(ok ? 0.15 : 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(actx.destination);
    o.start(t);
    o.stop(t + dur);
  } catch { /* audio non disponibile */ }
}

function buzz(pattern) {
  if (S.vibrate && navigator.vibrate) navigator.vibrate(pattern);
}

/* ================= Navigazione ================= */

function show(name) {
  document.querySelectorAll('.screen').forEach(el => el.classList.toggle('active', el.id === 'screen-' + name));
  if (name === 'home') renderHome();
  if (name === 'stats') renderStats();
  if (name === 'settings') renderSettings();
  window.scrollTo(0, 0);
}

document.addEventListener('click', e => {
  const nav = e.target.closest('[data-nav]');
  if (nav) show(nav.dataset.nav);
});

/* ================= Home ================= */

for (const [id, key] of [['mode-select', 'mode'], ['diff-select', 'difficulty'], ['timer-select', 'timer']]) {
  document.getElementById(id).addEventListener('click', e => {
    const b = e.target.closest('button[data-value]');
    if (!b) return;
    S[key] = b.dataset.value;
    save();
    renderHome();
  });
}

function renderHome() {
  for (const [id, key] of [['mode-select', 'mode'], ['diff-select', 'difficulty'], ['timer-select', 'timer']]) {
    document.querySelectorAll(`#${id} button`).forEach(b => b.classList.toggle('selected', b.dataset.value === S[key]));
  }
  $('#timer-none-desc').textContent = `${S.sessionLength} domande`;
  $('#timer-pq-desc').textContent = `${S.questionTime} s/domanda`;
  $('#timer-blitz-desc').textContent = `${S.blitzTime} s`;

  const b = store.best[bestKey(S.mode, S.difficulty, S.timer)];
  $('#best-box').innerHTML = b
    ? `🏆 Record: <strong>${b.score}</strong> punti · ${b.correct}/${b.total} corrette · ${fmtDate(b.date)}`
    : 'Nessun record per questa combinazione';
}

$('#start-btn').addEventListener('click', startGame);
$('#retry-btn').addEventListener('click', startGame);

/* ================= Gioco ================= */

let game = null;

function startGame() {
  const diff = DIFF[S.difficulty];
  const now = performance.now();
  game = {
    mode: S.mode,
    difficulty: S.difficulty,
    timer: S.timer,
    optionsCount: diff.options,
    mult: diff.mult,
    score: 0, streak: 0, bestStreak: 0, correct: 0, total: 0,
    times: [], errors: [],
    q: null, qStart: 0, qDeadline: 0, locked: true,
    digits: '', suffix: '',
    endAt: S.timer === 'blitz' ? now + S.blitzTime * 1000 : 0,
    raf: 0, nextTimer: 0, over: false,
  };

  show('game');
  $('#hud-progress-label').textContent = game.timer === 'blitz' ? 'Tempo' : 'Domanda';
  $('#choices').hidden = !diff.options;
  $('#keypad-wrap').hidden = !!diff.options;
  if (!diff.options) renderKeypad();
  $('#timebar-fill').className = game.timer === 'none' ? 'progress' : '';

  nextQuestion();
  game.raf = requestAnimationFrame(tick);
}

function nextQuestion() {
  if (!game || game.over) return;
  if (game.timer !== 'blitz' && game.total >= S.sessionLength) return endGame();
  if (game.timer === 'blitz' && performance.now() >= game.endAt) return endGame();

  let q;
  do {
    q = game.mode === 'runway' ? makeRunwayQuestion(game.optionsCount) : makeHeadingQuestion(game.optionsCount);
  } while (game.q && q.fullPrompt === game.q.fullPrompt); // niente doppioni consecutivi

  game.q = q;
  game.digits = '';
  game.suffix = '';
  game.locked = false;
  renderQuestion();
  game.qStart = performance.now();
  if (game.timer === 'perQuestion') game.qDeadline = game.qStart + S.questionTime * 1000;
  updateHud();
}

function renderQuestion() {
  const q = game.q;
  $('#q-label').textContent = q.label;
  $('#q-value').textContent = q.prompt;
  $('#q-op').innerHTML = q.opHtml;
  $('#q-hint').textContent = q.hint;
  setFeedback('', '');

  if (game.optionsCount) {
    const c = $('#choices');
    c.className = 'choices n' + q.options.length;
    c.innerHTML = q.options
      .map((o, i) => `<button class="choice" data-value="${o}"><span class="kbd">${i + 1}</span>${o}</button>`)
      .join('');
  } else {
    $('#keypad-display').className = 'keypad-display';
    renderDisplay();
  }

  const el = $('#question');
  el.classList.remove('pop', 'shake');
  void el.offsetWidth; // riavvia animazione
  el.classList.add('pop');
}

function renderKeypad() {
  const withSuffix = game.mode === 'runway' && S.runwaySuffix;
  let html = '';
  if (withSuffix) html += ['L', 'C', 'R'].map(k => `<button class="key key-suf" data-key="${k}">${k}</button>`).join('');
  html += ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'].map(k => {
    if (k === 'back') return `<button class="key key-back" data-key="back" aria-label="Cancella">⌫</button>`;
    if (k === 'ok') return `<button class="key key-ok" data-key="ok">OK</button>`;
    return `<button class="key" data-key="${k}">${k}</button>`;
  }).join('');
  $('#keypad').innerHTML = html;
}

function renderDisplay() {
  const q = game.q;
  let html = '';
  for (let i = 0; i < q.maxDigits; i++) {
    const ch = game.digits[i];
    html += `<span class="${ch ? 'filled' : ''}">${ch || '_'}</span>`;
  }
  if (q.needsSuffix || game.suffix) {
    html += `<span class="${game.suffix ? 'filled' : ''}">${game.suffix || '_'}</span>`;
  }
  $('#keypad-display').innerHTML = html;
}

function keyInput(k) {
  if (!game || game.locked || game.optionsCount) return;
  const q = game.q;

  if (/^\d$/.test(k)) {
    if (game.digits.length < q.maxDigits) game.digits += k;
  } else if (k === 'L' || k === 'C' || k === 'R') {
    if (game.mode === 'runway' && S.runwaySuffix) game.suffix = game.suffix === k ? '' : k;
  } else if (k === 'back') {
    if (game.suffix) game.suffix = '';
    else game.digits = game.digits.slice(0, -1);
  } else if (k === 'ok') {
    if (game.digits) answer(game.digits + game.suffix);
    return;
  }

  renderDisplay();
  // invio automatico quando la risposta è completa
  if (game.digits.length === q.maxDigits && (!q.needsSuffix || game.suffix)) {
    answer(game.digits + game.suffix);
  }
}

$('#keypad').addEventListener('click', e => {
  const b = e.target.closest('[data-key]');
  if (b) keyInput(b.dataset.key);
});

$('#choices').addEventListener('click', e => {
  const b = e.target.closest('.choice');
  if (b && !b.disabled) answer(b.dataset.value);
});

function answer(value) {
  if (!game || game.locked) return;
  game.locked = true;

  const q = game.q;
  const rt = performance.now() - game.qStart;
  const ok = value != null && q.check(value);
  game.total++;

  let gained = 0;
  if (ok) {
    game.correct++;
    game.streak++;
    game.bestStreak = Math.max(game.bestStreak, game.streak);
    game.times.push(rt);
    const speedBonus = Math.max(0, 10 - Math.floor(rt / 500));          // 0–10 punti per la velocità
    const streakMult = 1 + Math.min(game.streak - 1, 10) * 0.1;          // fino a x2 con la serie
    gained = Math.round((10 + speedBonus) * game.mult * streakMult);
    game.score += gained;
  } else {
    game.streak = 0;
    game.errors.push({ prompt: q.fullPrompt, given: value == null ? '⏱' : value, correct: q.answer });
  }

  if (game.optionsCount) {
    document.querySelectorAll('#choices .choice').forEach(b => {
      if (b.dataset.value === q.answer) b.classList.add('ok');
      else if (b.dataset.value === value) b.classList.add('bad');
      b.disabled = true;
    });
  } else {
    $('#keypad-display').classList.add(ok ? 'ok' : 'bad');
  }

  if (ok) {
    setFeedback(`✓ +${gained}  ·  ${fmtSec(rt)}`, 'ok');
  } else {
    setFeedback(value == null ? `⏱ Tempo scaduto · era ${q.answer}` : `✗ Era ${q.answer}`, 'bad');
    const el = $('#question');
    el.classList.remove('pop', 'shake');
    void el.offsetWidth;
    el.classList.add('shake');
    buzz([60, 40, 60]);
  }
  beep(ok);
  updateHud();

  const delay = ok ? S.feedbackDelay : S.feedbackDelay * 2 + 500; // più tempo per leggere l'errore
  game.nextTimer = setTimeout(nextQuestion, delay);
}

function setFeedback(text, cls) {
  const f = $('#feedback');
  f.textContent = text;
  f.className = 'feedback ' + cls;
}

function updateHud() {
  $('#hud-score').textContent = game.score;
  $('#hud-streak').textContent = game.streak;
  if (game.timer !== 'blitz') {
    $('#hud-progress').textContent = `${Math.min(game.total + (game.locked ? 0 : 1), S.sessionLength)}/${S.sessionLength}`;
  }
}

function tick() {
  if (!game || game.over) return;
  const now = performance.now();
  const fill = $('#timebar-fill');
  let frac = null;

  if (game.timer === 'blitz') {
    const rem = game.endAt - now;
    frac = rem / (S.blitzTime * 1000);
    $('#hud-progress').textContent = Math.max(0, Math.ceil(rem / 1000)) + 's';
    if (rem <= 0) { endGame(); return; }
  } else if (game.timer === 'perQuestion') {
    if (!game.locked) {
      const rem = game.qDeadline - now;
      frac = rem / (S.questionTime * 1000);
      if (rem <= 0) answer(null);
    }
  } else {
    frac = 1 - game.total / S.sessionLength;
  }

  if (frac !== null) {
    fill.style.width = Math.max(0, Math.min(1, frac)) * 100 + '%';
    if (game.timer !== 'none') fill.classList.toggle('low', frac < 0.3);
  }
  game.raf = requestAnimationFrame(tick);
}

function quitGame() {
  if (!game) return;
  if (game.total > 0 && !game.over && !confirm('Interrompere la sessione? Il punteggio non verrà salvato.')) return;
  game.over = true;
  cancelAnimationFrame(game.raf);
  clearTimeout(game.nextTimer);
  game = null;
  show('home');
}
$('#quit-btn').addEventListener('click', quitGame);

function endGame() {
  if (!game || game.over) return;
  game.over = true;
  game.locked = true;
  cancelAnimationFrame(game.raf);
  clearTimeout(game.nextTimer);

  const avgMs = game.times.length ? game.times.reduce((a, b) => a + b, 0) / game.times.length : 0;
  const entry = {
    date: Date.now(),
    mode: game.mode,
    difficulty: game.difficulty,
    timer: game.timer,
    score: game.score,
    correct: game.correct,
    total: game.total,
    avgMs: Math.round(avgMs),
    bestStreak: game.bestStreak,
  };

  store.history.unshift(entry);
  store.history = store.history.slice(0, 300);

  const key = bestKey(entry.mode, entry.difficulty, entry.timer);
  const prev = store.best[key];
  const isRecord = entry.score > 0 && (!prev || entry.score > prev.score);
  if (isRecord) store.best[key] = entry;
  save();

  renderResults(entry, isRecord, prev, game.errors);
  show('results');
}

/* ================= Risultati ================= */

function statBox(label, value) {
  return `<div class="stat"><b>${value}</b><span>${label}</span></div>`;
}

function renderResults(e, isRecord, prev, errors) {
  $('#res-sub').textContent = `${MODE_LABEL[e.mode]} · ${DIFF[e.difficulty].label} · ${TIMER_LABEL[e.timer]}`;
  $('#res-score').textContent = e.score;
  $('#res-record').hidden = !isRecord;

  const acc = e.total ? Math.round((e.correct / e.total) * 100) : 0;
  $('#res-grid').innerHTML =
    statBox('Corrette', `${e.correct}/${e.total}`) +
    statBox('Precisione', acc + '%') +
    statBox('Tempo medio', e.avgMs ? fmtSec(e.avgMs) : '–') +
    statBox('Serie max', e.bestStreak) +
    (prev && !isRecord ? statBox('Record', prev.score) : '');

  $('#res-errors').innerHTML = errors.length
    ? `<h2 class="label">Da ripassare</h2><div class="list">` +
      errors.slice(0, 12).map(er =>
        `<div class="list-row"><span class="mono">${er.prompt}</span>
         <span class="right"><span class="bad-txt">${er.given}</span> → <span class="ok-txt">${er.correct}</span></span></div>`
      ).join('') + '</div>'
    : (e.total ? `<div class="empty">Nessun errore 👌</div>` : '');
}

/* ================= Statistiche ================= */

function renderStats() {
  const h = store.history;
  const totQ = h.reduce((a, s) => a + s.total, 0);
  const totC = h.reduce((a, s) => a + s.correct, 0);
  const avgMs = totC ? h.reduce((a, s) => a + s.avgMs * s.correct, 0) / totC : 0;

  let html = `<div class="stat-grid">
    ${statBox('Sessioni', h.length)}
    ${statBox('Risposte', totQ)}
    ${statBox('Precisione', totQ ? Math.round((totC / totQ) * 100) + '%' : '–')}
    ${statBox('Tempo medio', avgMs ? fmtSec(avgMs) : '–')}
  </div>`;

  // Precisione per esercizio
  for (const m of Object.keys(MODE_LABEL)) {
    const hs = h.filter(s => s.mode === m);
    const q = hs.reduce((a, s) => a + s.total, 0);
    const c = hs.reduce((a, s) => a + s.correct, 0);
    if (q) html += `<div class="list-row"><span>${MODE_LABEL[m]}</span><span class="mono">${c}/${q} · ${Math.round((c / q) * 100)}%</span></div>`;
  }

  html += `<h2 class="label">Record</h2>`;
  const rows = [];
  for (const m of Object.keys(MODE_LABEL))
    for (const d of Object.keys(DIFF))
      for (const t of Object.keys(TIMER_LABEL)) {
        const b = store.best[bestKey(m, d, t)];
        if (b) rows.push(
          `<div class="list-row"><span>${MODE_LABEL[m]} · ${DIFF[d].label} · ${TIMER_LABEL[t]}
           <br><span class="muted">${b.correct}/${b.total} · ${b.avgMs ? fmtSec(b.avgMs) : '–'} · ${fmtDate(b.date)}</span></span>
           <span class="mono" style="color:var(--accent);font-weight:800">${b.score}</span></div>`);
      }
  html += rows.length ? `<div class="list">${rows.join('')}</div>` : `<div class="empty">Ancora nessun record</div>`;

  html += `<h2 class="label">Ultime sessioni</h2>`;
  html += h.length
    ? `<div class="list">` + h.slice(0, 20).map(s =>
        `<div class="list-row"><span>${MODE_LABEL[s.mode]} · ${DIFF[s.difficulty].label} · ${TIMER_LABEL[s.timer]}
         <br><span class="muted">${fmtDate(s.date)} · ${s.correct}/${s.total}</span></span>
         <span class="mono">${s.score}</span></div>`).join('') + `</div>`
    : `<div class="empty">Gioca una sessione per vedere le statistiche</div>`;

  $('#stats-content').innerHTML = html;
}

/* ================= Impostazioni ================= */

function renderSettings() {
  document.querySelectorAll('[data-setting]').forEach(el => {
    const v = getPath(S, el.dataset.setting);
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = String(v);
  });
}

document.querySelectorAll('[data-setting]').forEach(el => {
  el.addEventListener('change', () => {
    const path = el.dataset.setting;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.type === 'number') v = Number(v);
    setPath(S, path, v);

    // almeno un'operazione sulle prue deve restare attiva
    if (path.startsWith('ops.') && !Object.values(S.ops).some(Boolean)) {
      setPath(S, path, true);
      el.checked = true;
    }
    save();
  });
});

$('#reset-btn').addEventListener('click', () => {
  if (!confirm('Cancellare tutti i punteggi e le statistiche? Le impostazioni restano.')) return;
  store.best = {};
  store.history = [];
  save();
  alert('Dati cancellati.');
});

/* ================= Tastiera fisica ================= */

document.addEventListener('keydown', e => {
  const gameActive = $('#screen-game').classList.contains('active');
  if (!gameActive) {
    if (e.key === 'Enter' && ($('#screen-home').classList.contains('active') || $('#screen-results').classList.contains('active'))) {
      e.preventDefault();
      startGame();
    }
    return;
  }
  if (!game) return;
  if (e.key === 'Escape') return quitGame();

  if (game.optionsCount) {
    const i = parseInt(e.key, 10);
    if (game.q && i >= 1 && i <= game.q.options.length) answer(game.q.options[i - 1]);
  } else {
    if (/^\d$/.test(e.key)) keyInput(e.key);
    else if (e.key === 'Backspace') keyInput('back');
    else if (e.key === 'Enter') { e.preventDefault(); keyInput('ok'); }
    else if (/^[lcr]$/i.test(e.key)) keyInput(e.key.toUpperCase());
  }
});

/* ================= Avvio ================= */

renderHome();
