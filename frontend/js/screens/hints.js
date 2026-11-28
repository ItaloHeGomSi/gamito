// ══════════════════════════════════
// CARTA E DICAS — ver o próprio número, escrever a dica, cronômetro de 3 minutos
// ══════════════════════════════════
function toggleCard(el) {
  el.classList.toggle('flipped');
  const label = document.getElementById('card-flip-label');
  if (label) label.textContent = el.classList.contains('flipped')
    ? 'Toque novamente para esconder'
    : 'Toque na carta para revelar';
}

function enterHintPhase(data) {
  setThemeGroup(data.selectedGroup !== undefined ? data.selectedGroup : state.groupIdx);
  state.selectedGroupLocal = data.selectedTheme;
  state.theme = state.groupThemes[data.selectedTheme];
  applyThemeToScreens();
  startHintTimer(data.hintStartTime || Date.now());
  showScreen('screen-card');
  // Mesa de pôquer distribuindo as cartas; sem ela (animações desligadas), a carta só "chega" na tela
  if (!DealScene.play(data)) FX.replay(document.getElementById('card-flip-wrap'), 'deal-in');
}
function applyThemeToScreens() {
  const theme = state.theme, n = state.myNumber;
  document.getElementById('corner-tl').textContent = n;
  document.getElementById('corner-br').textContent = n;
  document.getElementById('my-number').textContent = n;
  document.getElementById('theme-group-badge').textContent =
    `Tema ${state.themeNums[state.selectedGroupLocal]} de 200`;
  document.getElementById('theme-name').textContent = theme.name;
  document.getElementById('scale-min').textContent = theme.min;
  document.getElementById('scale-max').textContent = theme.max;
  document.getElementById('ord-theme-name').textContent = theme.name;
  document.getElementById('ord-scale-min').textContent = theme.min;
  document.getElementById('ord-scale-max').textContent = theme.max;
  document.getElementById('card-host-controls').style.display = state.isHost ? 'block' : 'none';
  document.getElementById('card-guest-controls').style.display = state.isHost ? 'none' : 'block';
  // Reseta flip da carta
  const wrap = document.getElementById('card-flip-wrap');
  const label = document.getElementById('card-flip-label');
  if (wrap) wrap.classList.remove('flipped');
  if (label) label.textContent = 'Toque na carta para revelar';
  resetHintInput();
}

// ══════════════════════════════════
// DICAS
// ══════════════════════════════════
function onHintInput(el) {
  const val = el.value;
  document.getElementById('hint-char-count').textContent = val.length;
  const btn    = document.getElementById('confirm-hint-btn');
  const status = document.getElementById('hint-status');
  if (val.trim().length > 0) {
    btn.disabled = false;
    btn.classList.remove('confirmed');
    btn.textContent = 'Confirmar Dica ✓';
    status.textContent = '✏️ editando...';
    status.className = 'hint-status editing';
  } else {
    btn.disabled = true;
    btn.classList.remove('confirmed');
    status.textContent = '';
    status.className = 'hint-status';
  }
}

async function confirmHint() {
  const textarea = document.getElementById('my-hint-input');
  const val = textarea.value.trim();
  if (!val) return;
  await Rooms.sendHint(state.gameCode, state.myPlayerNum, val);
  const btn    = document.getElementById('confirm-hint-btn');
  const status = document.getElementById('hint-status');
  btn.disabled = true;
  btn.classList.add('confirmed');
  btn.textContent = '✓ Dica enviada!';
  status.textContent = '✓ enviada';
  status.className = 'hint-status sent';
  FX.flyCard(btn, playerAnchor(state.myPlayerNum));
}

function resetHintInput() {
  const textarea  = document.getElementById('my-hint-input');
  const btn       = document.getElementById('confirm-hint-btn');
  const status    = document.getElementById('hint-status');
  const charCount = document.getElementById('hint-char-count');
  if (textarea)  { textarea.value = ''; textarea.disabled = false; }
  if (btn)       { btn.disabled = true; btn.classList.remove('confirmed'); btn.textContent = 'Confirmar Dica ✓'; }
  if (status)    { status.textContent = ''; status.className = 'hint-status'; }
  if (charCount) charCount.textContent = '0';
}
function renderHintProgress(data) {
  const panel = document.getElementById('card-hints-panel');
  const hints = data.hints || {};
  const rp = state.roundPlayers;
  const sent = rp.filter(p => hints[p]).length;
  panel.innerHTML = rp.map(p => {
    const ok = !!hints[p], me = p === state.myPlayerNum;
    return `<div class="hint-row${me?' mine':''}${ok?' has-hint':''}"><div class="hint-body">
      <div class="hint-player-name">${esc(playerLabel(p))}${me?' (Você)':''}</div>
      <div class="hint-text${ok?'':' empty'}">${ok?'✓ Dica enviada':'✏️ Escrevendo...'}</div>
    </div></div>`;
  }).join('');
  document.getElementById('hints-sent-count').textContent = `${sent}/${rp.length}`;
  const b = document.getElementById('start-guess-btn');
  if (b) b.textContent = sent === rp.length ? 'Todos enviaram → Adivinhar' : `Revelar dicas (${sent}/${rp.length}) → Adivinhar`;
}

// ── Cronômetro (HINT_DURATION fica em backend/game/rules.js)
let timerInterval = null;

function startHintTimer(startTime) {
  clearInterval(timerInterval);
  const countEl  = document.getElementById('timer-count');
  const fillEl   = document.getElementById('timer-fill');
  const expEl    = document.getElementById('timer-expired');
  const textarea = document.getElementById('my-hint-input');
  expEl.style.display = 'none';
  if (textarea) textarea.disabled = false;

  function tick() {
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    const remaining = Math.max(0, HINT_DURATION - elapsed);
    const pct = (remaining / HINT_DURATION) * 100;

    const m = Math.floor(remaining / 60);
    const s = remaining % 60;
    countEl.textContent = `${m}:${s.toString().padStart(2,'0')}`;

    // Cores progressivas
    const isWarning = remaining <= 60;
    const isDanger  = remaining <= 30;
    countEl.className = `timer-count${isDanger?' danger':isWarning?' warning':''}`;
    fillEl.className  = `timer-fill${isDanger?' danger':isWarning?' warning':''}`;
    fillEl.style.width = pct + '%';

    // Tempo esgotado
    if (remaining === 0) {
      clearInterval(timerInterval);
      if (textarea) textarea.disabled = true;
      expEl.style.display = 'block';
    }
  }

  tick();
  timerInterval = setInterval(tick, 500);
}

function clearHintTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  const countEl = document.getElementById('timer-count');
  const fillEl  = document.getElementById('timer-fill');
  const expEl   = document.getElementById('timer-expired');
  const textarea = document.getElementById('my-hint-input');
  if (countEl) countEl.textContent = '3:00';
  if (fillEl)  { fillEl.style.width = '100%'; fillEl.className = 'timer-fill'; }
  if (expEl)   expEl.style.display = 'none';
  if (textarea) textarea.disabled = false;
}
