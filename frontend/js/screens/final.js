// ══════════════════════════════════
// FIM DE JOGO — campeão e placar final
// ══════════════════════════════════
function renderFinal(data) {
  const scores = data.scores || {};
  const ids = playerList(data.players);
  const top = Math.max(0, ...ids.map(p => scores['p' + p] || 0));
  const winners = ids.filter(p => (scores['p' + p] || 0) === top);
  const names = winners.map(p => playerLabel(p));
  document.getElementById('final-title').textContent =
    winners.length === 1 ? `${names[0]} venceu!` : 'Empate!';
  document.getElementById('final-sub').textContent =
    winners.length === 1 ? `${top} pontos em ${data.round || 1} rodada${(data.round||1)>1?'s':''}` : `${names.join(' e ')} com ${top} pontos`;
  renderScoreboard(document.getElementById('final-scoreboard'), data, false);
  document.getElementById('final-host-controls').style.display = state.isHost ? 'block' : 'none';
  document.getElementById('final-guest-controls').style.display = state.isHost ? 'none' : 'block';
}

async function resetMatch() {
  if (!state.isHost) return;
  await Rooms.resetMatch(state.gameCode);
}
