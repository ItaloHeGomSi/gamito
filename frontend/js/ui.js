// ══════════════════════════════════
// ESTADO LOCAL DA TELA E UTILIDADES DE INTERFACE
// ══════════════════════════════════
const state = {
  gameCode:'', numPlayers:0, myPlayerNum:1, nickname:'',
  isHost:false, round:1, roundKey:'', roundPlayers:[], target:10,
  groupIdx:0, groupThemes:[], themeNums:[], firstThemeNum:1, lastThemeNum:5,
  playerNumbers:[], myNumber:0, theme:null, selectedGroupLocal:null,
  playerNames:{},
  cards:[], guessOrder:[], guessAuthors:{}, guessSent:false, guessDirty:false
};

// ── Navegação entre telas
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo(0,0);
}

// ── Avisos e utilidades
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}
function copyCode() {
  navigator.clipboard?.writeText(state.gameCode).catch(()=>{});
  toast('Código copiado: ' + state.gameCode);
}
function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function playerLabel(num) {
  return state.playerNames[num] || `Jogador ${num}`;
}
// Cor fixa de cada jogador (avatar no painel e na barra), em tons que combinam com o feltro
const PLAYER_COLORS = ['#c9a25a', '#e07a6a', '#6fc2b4', '#93ade6', '#c99ad6', '#e6c46a', '#8fcf8a', '#e892b0', '#a6cbe0', '#dba982'];
function playerColor(num) {
  return PLAYER_COLORS[(num - 1) % PLAYER_COLORS.length];
}
function initial(num) {
  return (playerLabel(num).trim()[0] || '?').toUpperCase();
}
function numberOf(playerNum) {
  return state.playerNumbers[playerNum - 1];
}
// Mostra pontos com sinal: +2, −1, 0
function signed(n) {
  return n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0';
}
function updateRoundPills() {
  document.querySelectorAll('[data-round-pill]').forEach(el => el.textContent = `Rodada ${state.round} · meta ${state.target} pts`);
}
// Guarda no estado o grupo de temas escolhido
function setThemeGroup(gIdx) {
  const g = themeGroup(gIdx);
  state.groupIdx = gIdx;
  state.groupThemes = g.themes;
  state.themeNums = g.nums;
  state.firstThemeNum = g.nums[0];
  state.lastThemeNum = g.nums[4];
}

// Recalcula números/tema quando a rodada ou os jogadores da rodada mudam
function syncRound(data) {
  const round = data.round || 1;
  const rp = toArr(data.roundPlayers).filter(x => x != null).map(Number);
  const seed = data.matchSeed || '';
  const key = seed + '|' + round + '|' + rp.join(',');
  if (key === state.roundKey) return;
  state.roundKey = key;
  // A semente da partida evita repetir números/temas numa nova partida na mesma sala
  const g = computeGame(state.gameCode + (seed ? '#' + seed : ''), round);
  Object.assign(state, {
    round, roundPlayers: rp, numPlayers: rp.length,
    groupIdx: g.groupIdx, groupThemes: g.groupThemes, themeNums: g.themeNums,
    firstThemeNum: g.themeNums[0], lastThemeNum: g.themeNums[4],
    playerNumbers: g.playerNumbers, myNumber: g.playerNumbers[state.myPlayerNum - 1],
    theme: null, selectedGroupLocal: null
  });
  updateRoundPills();
}
