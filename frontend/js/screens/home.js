// ══════════════════════════════════
// TELA INICIAL — criar ou entrar numa sala
// ══════════════════════════════════
async function createRoom() {
  const nickname = document.getElementById('create-nickname').value.trim() || 'Jogador 1';
  const code = genCode();
  try {
    await Rooms.create(code, nickname);
    Object.assign(state, { gameCode:code, myPlayerNum:1, nickname, isHost:true, round:1, roundKey:'', playerNames:{1:nickname} });
    document.getElementById('lobby-code-val').textContent = code;
    showScreen('screen-lobby');
    startRoomListener(code);
  } catch(err) { alert('Erro ao criar sala: ' + err.message); }
}

async function joinRoom() {
  const nickname = document.getElementById('join-nickname').value.trim();
  const code = document.getElementById('join-code').value.trim().toUpperCase();
  if (!code) { alert('Insira o código da sala!'); return; }
  if (!nickname) { alert('Insira seu nome!'); return; }
  try {
    const existing = await Rooms.get(code);
    if (!existing) { alert('Sala não encontrada!'); return; }
    if (existing.status !== 'lobby') { alert('Esta partida já começou! Espere ela terminar para entrar.'); return; }
    const myPlayerNum = firstFreeSlot(existing.players);
    if (myPlayerNum === null) { alert('Sala cheia!'); return; }

    await Rooms.join(code, myPlayerNum, nickname);
    Object.assign(state, { gameCode:code, myPlayerNum, nickname, isHost:false, round:existing.round||1, roundKey:'', playerNames:{} });
    document.getElementById('lobby-code-val').textContent = code;
    showScreen('screen-lobby');
    startRoomListener(code);
  } catch(err) { alert('Erro ao entrar na sala: ' + err.message); }
}
