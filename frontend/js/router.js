// ══════════════════════════════════
// ROTEADOR — escuta a sala e leva cada jogador para a tela certa pelo "status"
// ══════════════════════════════════
let roomListener = null;
let lastPhase = '';

function startRoomListener(code) {
  if (roomListener) Rooms.unwatch(state.gameCode);
  lastPhase = '';
  roomListener = Rooms.watch(code, data => {
    // Sala apagada (host saiu ou desconectou)
    if (!data) {
      if (!state.isHost) {
        Rooms.unwatch(code); roomListener = null; lastPhase = '';
        clearHintTimer(); hideMatchPanel(); DealScene.stop();
        showScreen('screen-home');
        toast('A sala foi encerrada pelo host.');
      }
      return;
    }

    playerList(data.players).forEach(p => {
      const n = data.players[p]?.name;
      if (n) state.playerNames[p] = n;
    });

    // Detecta se este jogador foi expulso
    if (!state.isHost && data.kicked?.[state.myPlayerNum]) {
      if (roomListener) { Rooms.unwatch(state.gameCode); roomListener = null; }
      lastPhase = '';
      clearHintTimer(); hideMatchPanel(); DealScene.stop();
      showScreen('screen-home');
      toast('⛔ Você foi expulso da sala pelo host.');
      return;
    }

    const status = data.status || 'lobby';
    if (status !== 'playing') DealScene.stop(); // a mesa só existe no começo da fase de dicas
    if (status !== 'lobby') syncRound(data);
    renderMatchPanel(data);
    const phase = `${status}|${data.round || 1}`;
    const isNew = phase !== lastPhase;
    lastPhase = phase;

    switch (status) {
      case 'lobby':
        if (isNew) { state.round = data.round || 1; state.roundKey = ''; clearHintTimer(); showScreen('screen-lobby'); }
        updateLobbyUI(data);
        break;
      case 'theme-pick':
        if (isNew) { renderThemePicker(); showScreen('screen-theme-pick'); }
        updateThemeSyncUI(data);
        break;
      case 'playing':
        if (isNew) enterHintPhase(data);
        renderHintProgress(data);
        break;
      case 'guessing':
        if (isNew) enterGuessing(data);
        renderGuessProgress(data);
        break;
      case 'reveal':
        if (isNew) showScreen('screen-results');
        renderReveal(data);
        break;
      case 'final':
        if (isNew) { showScreen('screen-final'); FX.confetti(); }
        renderFinal(data);
        break;
    }
  });
}

// ── Sair da sala: o host encerra a sala para todos; os outros só liberam o próprio lugar
async function leaveRoom() {
  if (state.gameCode) {
    const code = state.gameCode;
    if (roomListener) { Rooms.unwatch(code); roomListener = null; }
    lastPhase = '';
    clearHintTimer(); hideMatchPanel(); DealScene.stop();
    try {
      if (state.isHost) await Rooms.removeRoom(code);
      else await Rooms.removePlayer(code, state.myPlayerNum);
    } catch(e) {}
  }
  showScreen('screen-home');
}
