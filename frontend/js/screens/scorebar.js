// ══════════════════════════════════
// PLACAR FIXO NO TOPO — visível durante toda a partida
// ══════════════════════════════════
function renderScorebar(data) {
  const bar = document.getElementById('scorebar');
  const inMatch = data && data.status && data.status !== 'lobby';
  document.body.classList.toggle('in-match', !!inMatch);
  if (!inMatch) { bar.innerHTML = ''; state.lastScores = {}; return; }
  const scores = data.scores || {};
  const me = state.myPlayerNum;
  const rows = playerList(data.players).map(p => ({ p, s: scores['p' + p] || 0 })).sort((a, b) => b.s - a.s || a.p - b.p);
  const top = rows.length ? rows[0].s : 0;
  const prev = state.lastScores || {};
  bar.innerHTML = `<div class="sbar-round">${data.status === 'final' ? 'Final' : `Rodada ${data.round || 1} · meta ${TARGET_SCORE}`}</div>` +
    rows.map(r => {
      const bump = prev[r.p] !== undefined && prev[r.p] !== r.s;
      return `<div class="sbar-chip${r.p===me?' me':''}${top>0 && r.s===top?' lead':''}${bump?' bump':''}">
        ${top>0 && r.s===top ? '👑 ' : ''}${esc(playerLabel(r.p))} <b>${r.s}</b></div>`;
    }).join('');
  state.lastScores = Object.fromEntries(rows.map(r => [r.p, r.s]));
}
function hideScorebar() {
  document.body.classList.remove('in-match');
  document.getElementById('scorebar').innerHTML = '';
  state.lastScores = {};
}
