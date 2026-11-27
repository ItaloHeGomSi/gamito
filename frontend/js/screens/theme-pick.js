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
// ROLETA
// ══════════════════════════════════
const GROUP_LABELS = Array.from({length:40}, (_, g) => `Grupo ${g*5+1}–${g*5+5}`);
let rouletteSpinning = false;
const ITEM_H = 42;          // deve bater com height:42px do CSS
const DRUM_OFFSET = 44;     // (130 - 42) / 2 = 44 → centraliza no drum
const DRUM_REPS = 14;          // 14 × 40 = 560 itens
const DRUM_START_REP = 3;      // posição inicial na repetição 3 (índice 120+)
const DRUM_EXTRA_LOOPS = 4;    // voltas extras antes do destino

function initRouletteDrum(currentIdx) {
  const drum = document.getElementById('roulette-drum');
  if (!drum) return;
  // Gera DRUM_REPS repetições — espaço suficiente para qualquer animação
  const all = Array.from({length: DRUM_REPS}, () => GROUP_LABELS).flat();
  drum.innerHTML = all.map(lbl => `<div class="roulette-item">${lbl}</div>`).join('');
  // Posiciona no grupo atual na repetição DRUM_START_REP
  const targetIdx = DRUM_START_REP * 40 + currentIdx;
  drum.style.transition = 'none';
  drum.style.transform = `translateY(${DRUM_OFFSET - targetIdx * ITEM_H}px)`;
  updateDrumHighlight(currentIdx, targetIdx);
  document.getElementById('roulette-result').innerHTML =
    `Grupo atual: <strong>${GROUP_LABELS[currentIdx]}</strong>`;
}

function updateDrumHighlight(gIdx, targetIdx) {
  const base = targetIdx !== undefined ? targetIdx : (DRUM_START_REP * 40 + gIdx);
  document.querySelectorAll('.roulette-item').forEach((el, i) => {
    el.classList.remove('center','near-1','near-2');
    const dist = Math.abs(i - base);
    if (dist === 0) el.classList.add('center');
    else if (dist === 1) el.classList.add('near-1');
    else if (dist === 2) el.classList.add('near-2');
  });
}

function spinRoulette() {
  if (rouletteSpinning) return;
  rouletteSpinning = true;

  const btn    = document.getElementById('btn-spin');
  const outer  = document.querySelector('.roulette-drum-outer');
  const drum   = document.getElementById('roulette-drum');
  const result = document.getElementById('roulette-result');

  btn.disabled = true;
  btn.textContent = '⏳ Girando...';
  outer.classList.add('spinning');
  outer.classList.remove('landing');
  result.classList.remove('landed');
  result.innerHTML = '🎲 Sorteando...';

  const finalGroup = Math.floor(Math.random() * 40);

  // Destino: avança EXTRA_LOOPS voltas a partir da posição inicial (rep START_REP)
  // finalIdx fica dentro do drum garantidamente
  const finalIdx = (DRUM_START_REP + DRUM_EXTRA_LOOPS) * 40 + finalGroup;
  // Ex: (3+4)*40 + finalGroup = 280 + finalGroup → máx 319, drum tem 560 ✓
  const finalY = DRUM_OFFSET - finalIdx * ITEM_H;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      drum.style.transition = 'transform 3.6s cubic-bezier(0.08, 0.82, 0.17, 1)';
      drum.style.transform  = `translateY(${finalY}px)`;
    });
  });

  setTimeout(() => {
    outer.classList.remove('spinning');
    outer.classList.add('landing');
    updateDrumHighlight(finalGroup, finalIdx);
    result.classList.add('landed');
    result.innerHTML = `🎯 Sorteado: <strong>${GROUP_LABELS[finalGroup]}</strong>`;
    btn.disabled = false;
    btn.textContent = '🎰 Girar Novamente';
    rouletteSpinning = false;

    setTimeout(() => outer.classList.remove('landing'), 1500);

    // Reposiciona para rep DRUM_START_REP sem animação
    setTimeout(() => {
      const resetIdx = DRUM_START_REP * 40 + finalGroup;
      drum.style.transition = 'none';
      drum.style.transform  = `translateY(${DRUM_OFFSET - resetIdx * ITEM_H}px)`;
      updateDrumHighlight(finalGroup, resetIdx);
    }, 500);

    onGroupChange(String(finalGroup));
  }, 3700);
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
