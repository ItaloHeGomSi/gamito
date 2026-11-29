// ══════════════════════════════════
// REGRAS DO JOGO
// Funções puras: recebem dados e devolvem resultados, sem tocar na tela nem no Firebase.
// ══════════════════════════════════
// Meta de pontos: cada tópico vale no máximo 1 por rodada, então a meta não depende de quantos jogam
// (com 2 jogadores há menos tópicos, então a meta é menor)
function targetFor(n) {
  return (n || 0) <= 2 ? 12 : 15;
}
// Meta da partida: fixada quando o host inicia; no lobby acompanha quem está na sala
function matchTarget(data) {
  if (data && data.status && data.status !== 'lobby' && data.targetScore) return data.targetScore;
  return targetFor(playerList(data && data.players).length);
}
const HINT_DURATION = 180; // tempo para escrever a dica, em segundos
const MAX_PLAYERS = 10;
const LETTERS = 'ABCDEFGHIJ';

// ── Utilidades de dados
function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({length:6}, () => chars[Math.floor(Math.random()*chars.length)]).join('');
}
// Firebase pode devolver nós com chave numérica como array (com buracos): estes helpers normalizam
function playerList(obj) {
  return Object.keys(obj || {}).filter(k => obj[k]).map(Number).sort((a,b) => a-b);
}
function toArr(v) {
  if (Array.isArray(v)) return v;
  if (!v) return [];
  return Object.keys(v).sort((a,b) => a-b).map(k => v[k]);
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length-1; i > 0; i--) { const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]] = [a[j],a[i]]; }
  return a;
}
// Primeiro número de jogador livre na sala (o 1 é sempre do host); null se estiver cheia
function firstFreeSlot(players) {
  const taken = playerList(players);
  for (let i = 2; i <= MAX_PLAYERS; i++) if (!taken.includes(i)) return i;
  return null;
}
function topScore(scores) {
  return Math.max(0, ...Object.values(scores || {}));
}

// ── Temas: 40 grupos de 5
function themeGroup(gIdx) {
  return {
    themes: THEMES.slice(gIdx*5, gIdx*5+5),
    nums: Array.from({length:5}, (_, i) => gIdx*5 + i + 1)
  };
}

// ── Sorteio da rodada: grupo de temas e números (1 a 100) de cada jogador
function computeGame(code, round = 1) {
  // Seed separada para temas (garante que temas e números não se influenciam)
  const rngTheme = mulberry32(hashCode(code + '|r' + round + '|theme'));
  const groupIdx = Math.floor(rngTheme() * 40); // 40 grupos × 5 = 200 temas
  const { themes: groupThemes, nums: themeNums } = themeGroup(groupIdx);

  // Seed separada para números — sempre 1 a 100, um por slot (1 a 10)
  const rngNums = mulberry32(hashCode(code + '|r' + round + '|nums'));
  const pool = Array.from({length:100}, (_, i) => i + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rngNums() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return { groupIdx, groupThemes, themeNums, playerNumbers: pool.slice(0, 10) };
}

// ── Cartas da rodada: embaralhadas, sem relação com a ordem de chegada das dicas
function buildCards(roundPlayers, hints) {
  return shuffle(roundPlayers.map(p => hints[p] ? { p, h: hints[p] } : { p }));
}

// ══════════════════════════════════
// PONTUAÇÃO
// Cada tópico vale no máximo 1 ponto por rodada:
// Quem adivinha: +1 posições (acertou pelo menos metade) · +1 autores (acertou pelo menos metade)
// Quem deu a dica: +1 melhor dica (mais votada) · +1 clareza (maioria acertou a posição) · +1 disfarce (ninguém descobriu)
//                  −1 dica menos votada (só se for a única com menos votos)
// Com só 2 jogadores o autor é óbvio: não há ponto de autor nem de disfarce
// playerNumbers[p - 1] é o número secreto do jogador p
// ══════════════════════════════════
function scoreRound(cards, guesses, roundPlayers, playerNumbers) {
  const numberOf = p => playerNumbers[p - 1];
  const zero = () => ({ pos:0, auth:0, clear:0, disg:0, best:0, worst:0, total:0 });
  const correctOrder = cards.map((_, i) => i).sort((a, b) => numberOf(cards[b].p) - numberOf(cards[a].p));
  const correctPos = {};
  correctOrder.forEach((ci, pos) => correctPos[ci] = pos);

  const pts = {};
  roundPlayers.forEach(p => pts[p] = zero());
  cards.forEach(c => { if (!pts[c.p]) pts[c.p] = zero(); });
  const stats = cards.map(() => ({ voters:0, posHits:0, authHits:0, votes:0 }));

  const duo = Object.keys(pts).length <= 2;
  Object.keys(pts).map(Number).forEach(G => {
    const g = guesses?.[G];
    if (!g) return;
    const order = toArr(g.order).map(Number);
    const authors = g.authors || {};
    const v = g.vote;
    let seen = 0, posOk = 0, authOk = 0;
    if (v !== undefined && v !== null && cards[v] && cards[v].p !== G && cards[v].h) stats[v].votes++;
    order.forEach((ci, pos) => {
      const c = cards[ci];
      if (!c || c.p === G || !c.h) return;
      const s = stats[ci];
      s.voters++; seen++;
      if (pos === correctPos[ci]) { posOk++; s.posHits++; }
      if (!duo && Number(authors['c' + ci]) === c.p) { authOk++; s.authHits++; }
    });
    if (seen && posOk * 2 >= seen) pts[G].pos = 1;
    if (seen && !duo && authOk * 2 >= seen) pts[G].auth = 1;
  });

  cards.forEach((c, ci) => {
    const s = stats[ci];
    if (!c.h || !s.voters) return;
    if (s.posHits * 2 > s.voters) pts[c.p].clear = 1;
    if (!duo && s.authHits === 0) pts[c.p].disg = 1;
  });
  // Melhor dica: a(s) mais votada(s) — empate dá +1 para cada autor empatado
  const maxVotes = Math.max(0, ...stats.map(s => s.votes));
  const bestCards = maxVotes > 0 ? cards.map((_, i) => i).filter(i => stats[i].votes === maxVotes) : [];
  bestCards.forEach(ci => pts[cards[ci].p].best = 1);
  // Menos votada: só perde 1 se for a única com menos votos (empate ninguém perde)
  const withHint = cards.map((_, i) => i).filter(i => cards[i].h);
  const minVotes = Math.min(...withHint.map(i => stats[i].votes));
  const lows = withHint.filter(i => stats[i].votes === minVotes);
  const worstCard = withHint.length >= 2 && lows.length === 1 && !bestCards.includes(lows[0]) ? lows[0] : null;
  if (worstCard !== null) pts[cards[worstCard].p].worst = -1;
  Object.values(pts).forEach(x => x.total = x.pos + x.auth + x.clear + x.disg + x.best + x.worst);
  return { pts, stats, correctOrder, correctPos, bestCards, maxVotes, worstCard, duo };
}

// Soma os pontos da rodada ao placar geral
function addRoundPoints(scores, roundPoints) {
  const out = Object.assign({}, scores || {});
  Object.entries(roundPoints || {}).forEach(([k, v]) => out[k] = (out[k] || 0) + (v?.total || 0));
  return out;
}
