// ══════════════════════════════════
// LOBBY — lista de jogadores, expulsar e iniciar a partida
// ══════════════════════════════════
function updateLobbyUI(data) {
  const joined = playerList(data.players);
  document.getElementById('lobby-subtitle').textContent = `Primeiro a ${state.target} pontos vence · ${joined.length} jogador${joined.length!==1?'es':''} na sala`;
  const grid = document.getElementById('lobby-players-grid');
  grid.innerHTML = '';
  joined.forEach(i => {
    const isMe = i === state.myPlayerNum;
    const isHost = i === 1;
    const name = data.players?.[i]?.name || `Jogador ${i}`;
    const slot = document.createElement('div');
    slot.className = `lp-slot joined${isMe?' is-me':''}`;

    // Botão de kick: só aparece para o host, em jogadores que não são ele mesmo
    const kickBtn = (state.isHost && !isHost && !isMe)
      ? `<button class="lp-kick" onclick="kickPlayer(${i})">Expulsar</button>`
      : '';

    slot.innerHTML = `
      <div class="lp-num">${i}</div>
      <div class="lp-info">
        <div class="lp-name">${esc(name)}${isHost?' &nbsp;<span class="host-badge">👑 Host</span>':''}</div>
        <div class="lp-tag">${isMe?'★ Você está aqui':'✓ Na sala'}</div>
      </div>
      ${kickBtn || '<div class="lp-icon">✓</div>'}
    `;
    grid.appendChild(slot);
  });
  document.getElementById('lobby-status-msg').textContent = state.isHost ? 'Inicie quando todos estiverem prontos!' : 'Aguardando o host iniciar...';
  if (state.isHost) {
    document.getElementById('host-controls').style.display = 'block';
    document.getElementById('guest-controls').style.display = 'none';
    const btn = document.getElementById('start-btn');
    btn.disabled = joined.length < 2;
    btn.textContent = joined.length < 2 ? 'Aguardando mais jogadores...' : `Iniciar com ${joined.length} jogadores →`;
  } else {
    document.getElementById('host-controls').style.display = 'none';
    document.getElementById('guest-controls').style.display = 'block';
  }
}

async function kickPlayer(playerNum) {
  if (!state.isHost) return;
  const name = state.playerNames[playerNum] || `Jogador ${playerNum}`;
  if (!confirm(`Expulsar ${name} da sala?`)) return;
  await Rooms.kick(state.gameCode, playerNum);
}

// Host começa a partida (rodada 1, placar zerado)
async function hostStartGame() {
  if (!state.isHost) return;
  const rp = playerList(await Rooms.getPlayers(state.gameCode));
  if (rp.length < 2) { alert('É preciso pelo menos 2 jogadores!'); return; }
  await Rooms.startMatch(state.gameCode, rp);
}
