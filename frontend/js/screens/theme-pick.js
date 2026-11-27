// ══════════════════════════════════
// ESCOLHA DO TEMA — roleta/seleção do grupo pelo host, sincronizada com os outros
// ══════════════════════════════════
function renderThemePicker(selectedGroupIdx) {
  const gIdx = selectedGroupIdx !== undefined ? selectedGroupIdx : state.groupIdx;
  setThemeGroup(gIdx);
  state.selectedGroupLocal = null;

  document.getElementById('tp-sub').textContent =
    state.isHost ? 'Gire a roleta ou escolha manualmente!' : 'O Jogador 1 está escolhendo o tema...';
  document.getElementById('tp-group-label').textContent =
    `Grupo ${state.firstThemeNum}–${state.lastThemeNum}`;

  if (state.isHost) {
    document.getElementById('tp-roulette-area').style.display = 'block';
    document.getElementById('tp-group-badge-wrap').style.display = 'none';
    // Preenche select manual na primeira vez
    const sel = document.getElementById('tp-group-select');
    if (sel.options.length === 0) {
      for (let g = 0; g < 40; g++) {
        const opt = document.createElement('option');
        opt.value = g;
        opt.textContent = `Grupo ${g*5+1}–${g*5+5}`;
        sel.appendChild(opt);
      }
    }
    sel.value = gIdx;
    initRouletteDrum(gIdx);
  } else {
    document.getElementById('tp-roulette-area').style.display = 'none';
    document.getElementById('tp-group-badge-wrap').style.display = 'flex';
  }

  document.getElementById('tp-host-area').style.display = state.isHost ? 'block' : 'none';
  document.getElementById('tp-guest-area').style.display = state.isHost ? 'none' : 'block';

  renderThemeCards(gIdx);
  if (state.isHost) document.getElementById('tp-confirm-btn').disabled = true;
}

function renderThemeCards(gIdx) {
  const grid = document.getElementById('tp-grid');
  grid.innerHTML = '';
  const { themes, nums } = themeGroup(gIdx);
  themes.forEach((theme, i) => {
    const card = document.createElement('div');
    card.className = `tp-card${state.isHost?' interactive':''}`;
    card.dataset.i = i;
    card.innerHTML = `
      <div class="tp-num">${nums[i]}</div>
      <div class="tp-info">
        <div class="tp-name">${theme.name}</div>
        <div class="tp-scale">
          <div class="tp-smin">${theme.min}</div><div class="tp-sarrow"></div><div class="tp-smax">${theme.max}</div>
        </div>
      </div>
      <div class="tp-check">✓</div>
    `;
    if (state.isHost) card.addEventListener('click', () => selectThemeLocal(i));
    grid.appendChild(card);
  });
}

// ══════════════════════════════════
// ROLETA — tambor com os 40 grupos, animado quadro a quadro:
//   recuo → acelera → gira rápido → freia → passa do ponto e volta ao grupo sorteado
// ══════════════════════════════════
const GROUP_LABELS = Array.from({length:40}, (_, g) => `Grupo ${g*5+1}–${g*5+5}`);
let rouletteSpinning = false;
const ITEM_H = 42;          // deve bater com height:42px do CSS
const DRUM_OFFSET = 44;     // (130 - 42) / 2 = 44 → centraliza no drum
const DRUM_REPS = 14;          // 14 × 40 = 560 itens
const DRUM_START_REP = 3;      // posição inicial na repetição 3 (índice 120+)
const DRUM_EXTRA_LOOPS = 4;    // voltas extras antes do destino
// Tempos do giro (ms) e quanto o tambor passa do ponto antes de voltar (em itens)
const SPIN = { windup:220, accel:450, cruise:1000, decel:2100, settle:380, back:.45, overshoot:.38 };

let drumPos = 0;      // posição atual do tambor, em itens (pode ser fracionária)
let drumCenter = -1;  // item destacado no visor

function drumY(pos) { return DRUM_OFFSET - pos * ITEM_H; }
function setDrumPos(pos) {
  drumPos = pos;
  document.getElementById('roulette-drum').style.transform = `translateY(${drumY(pos)}px)`;
  setDrumCenter(Math.round(pos));
}
// Destaca o item do visor e os vizinhos — mexe só nos itens que mudaram (barato a cada quadro)
function setDrumCenter(idx) {
  if (idx === drumCenter) return;
  const items = document.getElementById('roulette-drum').children;
  for (let d = -2; d <= 2; d++) items[drumCenter + d]?.classList.remove('center', 'near-1', 'near-2');
  items[idx]?.classList.add('center');
  items[idx - 1]?.classList.add('near-1'); items[idx + 1]?.classList.add('near-1');
  items[idx - 2]?.classList.add('near-2'); items[idx + 2]?.classList.add('near-2');
  drumCenter = idx;
}

function initRouletteDrum(currentIdx) {
  const drum = document.getElementById('roulette-drum');
  if (!drum || rouletteSpinning) return;
  // Gera DRUM_REPS repetições — espaço suficiente para qualquer giro
  const all = Array.from({length: DRUM_REPS}, () => GROUP_LABELS).flat();
  drum.innerHTML = all.map(lbl => `<div class="roulette-item">${lbl}</div>`).join('');
  drum.style.transition = 'none';
  drumCenter = -1;
  setDrumPos(DRUM_START_REP * 40 + currentIdx);
  document.getElementById('roulette-result').innerHTML =
    `Grupo atual: <strong>${GROUP_LABELS[currentIdx]}</strong>`;
}

// Posição do tambor no instante t (ms) do giro: de "from" até "to"
function spinPosition(t, from, to) {
  const { windup, accel, cruise, decel, settle, back, overshoot } = SPIN;
  if (t < windup) return from - back * Math.sin(Math.PI * t / windup);          // pequeno recuo
  t -= windup;
  const dist = (to + overshoot) - from;
  const vmax = dist / (accel / 2 + cruise + decel / 3);                         // itens por ms
  if (t < accel) return from + vmax * t * t / (2 * accel);                      // acelera
  let pos = from + vmax * accel / 2; t -= accel;
  if (t < cruise) return pos + vmax * t;                                         // gira rápido
  pos += vmax * cruise; t -= cruise;
  if (t < decel) { const u = t / decel; return pos + (vmax * decel / 3) * (1 - Math.pow(1 - u, 3)); } // freia
  t -= decel;
  const u = Math.min(1, t / settle);
  return (to + overshoot) - overshoot * (1 - Math.pow(1 - u, 2));               // volta ao grupo
}
function spinSpeed(t, from, to) { // itens por segundo, para o efeito de "borrão"
  return Math.abs(spinPosition(t + 8, from, to) - spinPosition(t, from, to)) * 125;
}

function spinRoulette() {
  if (rouletteSpinning) return;
  rouletteSpinning = true;

  const btn    = document.getElementById('btn-spin');
  const outer  = document.querySelector('.roulette-drum-outer');
  const result = document.getElementById('roulette-result');
  const pointer = document.getElementById('roulette-pointer');

  btn.disabled = true;
  btn.textContent = '🎰 Girando...';
  outer.classList.add('spinning');
  outer.classList.remove('landing');
  result.classList.remove('landed');
  result.innerHTML = '🎲 Sorteando...';
  Rooms.setSpinning(state.gameCode, true); // os outros jogadores veem que a roleta está girando
  document.getElementById('tp-grid').classList.add('dim'); // temas do grupo anterior esmaecem durante o giro

  const finalGroup = Math.floor(Math.random() * 40);
  const from = drumPos;
  const to = (DRUM_START_REP + DRUM_EXTRA_LOOPS) * 40 + finalGroup; // sempre dentro do tambor (máx 319 de 560)
  const total = FX.reduced() ? 0 : SPIN.windup + SPIN.accel + SPIN.cruise + SPIN.decel + SPIN.settle;
  const t0 = performance.now();
  let lastTick = 0, lastCenter = Math.round(from);

  function frame(now) {
    const t = now - t0;
    if (t >= total) { setDrumPos(to); land(); return; }
    setDrumPos(spinPosition(t, from, to));
    outer.classList.toggle('fast', spinSpeed(t, from, to) > 22);
    // "Tique" do marcador a cada grupo que passa (limitado para não piscar demais)
    const c = Math.round(drumPos);
    if (c !== lastCenter && now - lastTick > 70) { FX.replay(pointer, 'tick'); lastTick = now; }
    lastCenter = c;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function land() {
    rouletteSpinning = false;
    outer.classList.remove('spinning', 'fast');
    onGroupChange(String(finalGroup)); // grava o grupo (e encerra o "girando") e mostra os 5 temas dele
    outer.classList.add('landing');
    setTimeout(() => outer.classList.remove('landing'), 1500);
    result.classList.add('landed');
    result.innerHTML = `🎯 Sorteado: <strong>${GROUP_LABELS[finalGroup]}</strong>`;
    btn.disabled = false;
    btn.textContent = '🎰 Girar Novamente';
    document.getElementById('tp-grid').classList.remove('dim');
    FX.stagger(document.getElementById('tp-grid')); // os temas do grupo entram em sequência
  }
}

function toggleManualSelect() {
  const sel = document.getElementById('tp-group-selector');
  sel.style.display = sel.style.display === 'none' ? 'block' : 'none';
}
function onGroupChange(val) {
  const gIdx = parseInt(val);
  renderThemePicker(gIdx);
  Rooms.setPendingGroup(state.gameCode, gIdx);
}
function selectThemeLocal(i) {
  state.selectedGroupLocal = i;
  document.querySelectorAll('.tp-card').forEach((c,j) => c.classList.toggle('selected', j===i));
  document.getElementById('tp-confirm-btn').disabled = false;
  Rooms.setPendingTheme(state.gameCode, i);
}
// Quem não é host acompanha em tempo real o grupo e o tema que o host está escolhendo
function updateThemeSyncUI(data) {
  if (!state.isHost) {
    const badge = document.querySelector('#tp-group-badge-wrap .tp-group-badge');
    badge.classList.toggle('spinning', !!data.spinning);
    document.getElementById('tp-grid').classList.toggle('dim', !!data.spinning);
    if (data.spinning) document.getElementById('tp-group-label').textContent = '🎰 Girando a roleta...';
    else if (badge.dataset.wasSpinning) { document.getElementById('tp-group-label').textContent = `Grupo ${state.firstThemeNum}–${state.lastThemeNum}`; FX.replay(badge, 'fx-pop'); FX.stagger(document.getElementById('tp-grid')); }
    badge.dataset.wasSpinning = data.spinning ? '1' : '';
    if (data.pendingGroup !== undefined && data.pendingGroup !== state.groupIdx) {
      const gIdx = data.pendingGroup;
      setThemeGroup(gIdx);
      document.getElementById('tp-group-label').textContent =
        `Grupo ${state.firstThemeNum}–${state.lastThemeNum}`;
      renderThemeCards(gIdx);
    }
    if (data.pendingTheme !== undefined) {
      document.querySelectorAll('.tp-card').forEach((c,i) =>
        c.classList.toggle('selected', i === data.pendingTheme));
    }
  }
}
async function confirmTheme() {
  if (!state.isHost || state.selectedGroupLocal === null) return;
  await Rooms.confirmTheme(state.gameCode, state.selectedGroupLocal, state.groupIdx);
}
