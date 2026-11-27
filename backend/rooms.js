// ══════════════════════════════════
// SALAS — toda leitura e escrita no Firebase passa por aqui.
// Estrutura no banco: rooms/{código}/ { status, round, players, hints, cards, guesses, scores, ... }
// status: lobby → theme-pick → playing → guessing → reveal (etapas 1–4) → theme-pick ... → final
// ══════════════════════════════════
const Rooms = {
  ref(code, path) {
    return db.ref(`rooms/${code}${path ? '/' + path : ''}`);
  },

  // ── Leitura
  async get(code) {
    return (await this.ref(code).once('value')).val();
  },
  async getPlayers(code) {
    return (await this.ref(code, 'players').once('value')).val();
  },
  watch(code, onChange) {
    return this.ref(code).on('value', snap => onChange(snap.val()));
  },
  unwatch(code) {
    this.ref(code).off();
  },

  // ── Entrar e sair
  async create(code, hostName) {
    await this.ref(code).set({ numPlayers:0, status:'lobby', round:1, targetScore:TARGET_SCORE, createdAt:Date.now() });
    const playerRef = this.ref(code, 'players/1');
    await playerRef.set({ joinedAt:Date.now(), name:hostName });
    playerRef.onDisconnect().remove();
    // Se o host desconectar, apaga a sala inteira automaticamente
    this.ref(code).onDisconnect().remove();
  },
  async join(code, playerNum, name) {
    // Remove flag de expulsão ANTES de registrar o jogador
    await this.ref(code, `kicked/${playerNum}`).remove();
    const playerRef = this.ref(code, `players/${playerNum}`);
    await playerRef.set({ joinedAt:Date.now(), name });
    playerRef.onDisconnect().remove();
  },
  async kick(code, playerNum) {
    // Primeiro marca como expulso, depois remove — evita race condition
    await this.ref(code, `kicked/${playerNum}`).set(true);
    await this.ref(code, `players/${playerNum}`).remove();
  },
  removeRoom(code) {
    return this.ref(code).remove();
  },
  removePlayer(code, playerNum) {
    return this.ref(code, `players/${playerNum}`).remove();
  },

  // ── Ações de qualquer jogador
  sendHint(code, playerNum, text) {
    return this.ref(code, `hints/${playerNum}`).set(text);
  },
  sendGuess(code, playerNum, guess) {
    return this.ref(code, `guesses/${playerNum}`).set({ ...guess, at: Date.now() });
  },

  // ── Ações do host (avançam a partida para todos)
  startMatch(code, roundPlayers) {
    const scores = {};
    roundPlayers.forEach(p => scores['p' + p] = 0);
    return this.ref(code).update({
      status:'theme-pick', round:1, targetScore:TARGET_SCORE, matchSeed: Date.now() % 1000000000,
      roundPlayers, numPlayers: roundPlayers.length, scores, roundPoints:null
    });
  },
  // Grava o grupo escolhido e, no mesmo envio, encerra o "girando" da roleta
  setPendingGroup(code, gIdx) {
    return this.ref(code).update({ pendingGroup:gIdx, spinning:null });
  },
  setSpinning(code, on) {
    return this.ref(code, 'spinning').set(on ? true : null);
  },
  setPendingTheme(code, i) {
    return this.ref(code, 'pendingTheme').set(i);
  },
  confirmTheme(code, themeIdx, groupIdx) {
    return this.ref(code).update({
      status:'playing', selectedTheme:themeIdx,
      selectedGroup:groupIdx, pendingGroup:null, pendingTheme:null, spinning:null,
      hintStartTime: Date.now(), hints:null
    });
  },
  startGuessing(code, cards) {
    return this.ref(code).update({ status:'guessing', cards, guesses:null });
  },
  // Grava os pontos da rodada; o placar geral só muda na etapa de pontuação (advanceReveal)
  revealResults(code, pts) {
    const roundPoints = {};
    Object.keys(pts).forEach(p => roundPoints['p' + p] = pts[p]);
    return this.ref(code).update({ status:'reveal', revealStage:1, roundPoints, scoredRound:null });
  },
  // Avança a revelação: 1 melhor dica → 2 autores → 3 números → 4 pontos → próxima rodada ou final
  async advanceReveal(code) {
    const d = await this.get(code);
    if (!d || d.status !== 'reveal') return;
    const stage = d.revealStage || 1;
    const r = d.round || 1;
    if (stage < 3) { await this.ref(code).update({ revealStage: stage + 1 }); return; }
    if (stage === 3) {
      // Aplica os pontos ao placar só agora (uma única vez por rodada)
      const upd = { revealStage: 4 };
      if (d.scoredRound !== r) {
        upd.scores = addRoundPoints(d.scores, d.roundPoints);
        upd.scoredRound = r;
      }
      await this.ref(code).update(upd);
      return;
    }
    // Alguém chegou à meta? Fim de jogo
    if (topScore(d.scores) >= TARGET_SCORE) {
      await this.ref(code).update({ status: 'final' });
      return;
    }
    // Próxima rodada: direto para a escolha de tema (sem passar pelo lobby)
    const rp = playerList(d.players);
    await this.ref(code).update({
      status:'theme-pick', round: r + 1, roundPlayers: rp, numPlayers: rp.length,
      selectedTheme:null, pendingTheme:null, pendingGroup:null, selectedGroup:null, spinning:null,
      hints:null, hintStartTime:null, cards:null, guesses:null, revealStage:null, roundPoints:null
    });
  },
  resetMatch(code) {
    return this.ref(code).update({
      status:'lobby', round:1, scores:null, roundPoints:null, roundPlayers:null, scoredRound:null,
      selectedTheme:null, pendingTheme:null, pendingGroup:null, selectedGroup:null, spinning:null,
      hints:null, hintStartTime:null, cards:null, guesses:null, revealStage:null, kicked:null
    });
  }
};
