// ══════════════════════════════════
// PAINEL DA PARTIDA — visível durante toda a partida
//  • Barra de jogo (topo): rodada, fases da rodada e "o que fazer agora / quem falta"
//  • Painel de jogadores: status de cada um na fase atual, pontos e progresso até a meta
//    (fixo à esquerda no computador; gaveta no celular, aberta pelos avatares da barra)
// ══════════════════════════════════
const PHASES = [
  { key:'theme-pick', label:'Tema' },
  { key:'playing',    label:'Dicas' },
  { key:'guessing',   label:'Palpites' },
  { key:'reveal',     label:'Resultado' }
];
const REVEAL_STAGE_NAMES = ['melhor dica', 'quem escreveu', 'a ordem dos números', 'pontuação'];

// Status de um jogador na fase atual: acting (precisa agir), done (já fez), idle (aguardando)
function playerStatus(p, data) {
  const status = data.status;
  if (status === 'theme-pick') return p === 1 ? { kind:'acting', text:'escolhendo o tema' } : { kind:'idle', text:'aguardando o tema' };
  if (status === 'playing')    return data.hints?.[p]   ? { kind:'done', text:'dica enviada' }   : { kind:'acting', text:'escrevendo a dica' };
  if (status === 'guessing')   return data.guesses?.[p] ? { kind:'done', text:'palpite enviado' } : { kind:'acting', text:'palpitando' };
  if (status === 'reveal') {
    if ((data.revealStage || 1) < 4) return { kind:'idle', text:'vendo o resultado' };
    const t = data.roundPoints?.['p' + p]?.total || 0;
    return { kind: t > 0 ? 'done' : 'idle', text: t ? `${signed(t)} nesta rodada` : 'sem pontos nesta rodada' };
  }
  if (status === 'final') return { kind:'idle', text:'' };
  return { kind:'idle', text:'' };
}

function nameList(ps) {
  const names = ps.map(p => playerLabel(p));
  if (names.length <= 3) return names.join(', ').replace(/, ([^,]*)$/, ' e $1');
  return `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`;
}

// Frase principal da barra: o que EU faço agora e por quem estamos esperando
function actionLine(data, ids) {
  const me = state.myPlayerNum;
  const acting = ids.filter(p => playerStatus(p, data).kind === 'acting');
  const waitingOthers = acting.filter(p => p !== me);
  const iAct = acting.includes(me);
  const allDone = acting.length === 0;
  switch (data.status) {
    case 'theme-pick':
      if (data.spinning && !state.isHost) return { you:false, text:`🎰 ${playerLabel(1)} está girando a roleta...` };
      return state.isHost ? { you:true, text:'Sua vez: gire a roleta e escolha o tema da rodada' }
                          : { you:false, text:`${playerLabel(1)} está escolhendo o tema` };
    case 'playing':
      if (iAct) return { you:true, text:'Sua vez: veja sua carta e escreva uma dica' };
      if (allDone) return state.isHost ? { you:true, text:'Todos enviaram! Avance para os palpites' } : { you:false, text:'Todos enviaram · aguardando o host avançar' };
      return { you:false, text:`Dica enviada ✓ · esperando ${nameList(waitingOthers)}` };
    case 'guessing':
      if (iAct) return { you:true, text:'Sua vez: descubra os autores e ordene os números' };
      if (allDone) return state.isHost ? { you:true, text:'Todos palpitaram! Revele o resultado' } : { you:false, text:'Todos palpitaram · aguardando o host revelar' };
      return { you:false, text:`Palpite enviado ✓ · esperando ${nameList(waitingOthers)}` };
    case 'reveal': {
      const stage = data.revealStage || 1;
      const txt = `Resultado ${stage}/4: ${REVEAL_STAGE_NAMES[stage - 1]}`;
      return state.isHost ? { you:true, text:`${txt} · avance quando todos virem` } : { you:false, text:txt };
    }
    case 'final':
      return { you:false, text:'Fim de jogo!' };
  }
  return { you:false, text:'' };
}

function renderMatchPanel(data) {
  const inMatch = data && data.status && data.status !== 'lobby';
  document.body.classList.toggle('in-match', !!inMatch);
  if (!inMatch) { hideMatchPanel(); return; }

  const scores = data.scores || {};
  const me = state.myPlayerNum;
  const ids = playerList(data.players);
  const rows = ids.map(p => ({ p, s: scores['p' + p] || 0, st: playerStatus(p, data) }))
                  .sort((a, b) => b.s - a.s || a.p - b.p);
  const top = rows.length ? rows[0].s : 0;
  const prevScores = state.lastScores || {};
  const prevStatus = state.lastStatus || {};

  // ── Barra: rodada + fases
  const phaseIdx = PHASES.findIndex(x => x.key === data.status);
  document.getElementById('hud-round').innerHTML = (data.status === 'final' ? 'Final' : `Rodada ${data.round || 1}`) +
    `<span class="hud-goal" title="Meta de pontos para vencer">🎯 Meta ${state.target}</span>`;
  document.getElementById('hud-phases').innerHTML = PHASES.map((ph, i) => {
    const cls = data.status === 'final' || i < phaseIdx ? 'done' : i === phaseIdx ? 'on' : '';
    return `<span class="hud-step ${cls}">${ph.label}</span>`;
  }).join('<span class="hud-sep">›</span>');

  // ── Barra: o que fazer agora
  const act = actionLine(data, ids);
  const lineEl = document.getElementById('hud-action');
  if (lineEl.dataset.text !== act.text) {
    lineEl.dataset.text = act.text;
    lineEl.textContent = act.text;
    lineEl.classList.toggle('you', act.you);
    FX.replay(lineEl, 'fx-swap');
  }

  // ── Barra (celular): avatares com status e pontos
  document.getElementById('hud-avatars').innerHTML = rows.map(r => `
    <div class="hud-av st-${r.st.kind}${r.p===me?' me':''}" data-player="${r.p}" title="${esc(playerLabel(r.p))}">
      <span class="av" style="--pc:${playerColor(r.p)}">${esc(initial(r.p))}</span>
      <b>${r.s}</b>
    </div>`).join('');
  const doneCount = rows.filter(r => r.st.kind === 'done').length;
  const actingCount = rows.filter(r => r.st.kind === 'acting').length;
  document.getElementById('hud-count').textContent =
    (data.status === 'playing' || data.status === 'guessing') ? `${doneCount}/${doneCount + actingCount}` : `${rows.length}`;

  // ── Painel de jogadores
  document.getElementById('pp-meta').textContent = `Meta: ${state.target} pontos · ${rows.length} jogador${rows.length !== 1 ? 'es' : ''}`;
  const list = document.getElementById('pp-list');
  FX.flip(list, () => {
    list.innerHTML = rows.map((r, i) => {
      const lead = top > 0 && r.s === top;
      const pct = Math.min(100, Math.round(r.s / state.target * 100));
      return `<div class="pp-row st-${r.st.kind}${r.p===me?' me':''}${lead?' lead':''}" data-key="${r.p}" data-player="${r.p}">
        <div class="pp-rank">${i + 1}º</div>
        <span class="av" style="--pc:${playerColor(r.p)}">${esc(initial(r.p))}</span>
        <div class="pp-info">
          <div class="pp-name">${lead ? '<span class="pp-crown">👑</span>' : ''}${esc(playerLabel(r.p))}${r.p===me?' <span class="pp-you">(você)</span>':''}${r.p===1?' <span class="pp-host">host</span>':''}</div>
          <div class="pp-status"><span class="pp-dot"></span>${esc(r.st.text)}</div>
          <div class="pp-bar"><span style="width:${pct}%"></span></div>
        </div>
        <div class="pp-score" data-score>${r.s}</div>
      </div>`;
    }).join('');
  });

  // ── Animações de mudança: pontos subindo e status que acabou de ficar "feito"
  rows.forEach(r => {
    const row = list.querySelector(`[data-key="${r.p}"]`);
    const prev = prevScores[r.p];
    if (prev !== undefined && prev !== r.s) {
      FX.countUp(row.querySelector('[data-score]'), prev, r.s, { duration:900 });
      FX.floatText(row.querySelector('[data-score]'), `+${r.s - prev}`);
      FX.replay(row, 'fx-glow');
      FX.replay(document.querySelector(`#hud-avatars [data-player="${r.p}"]`), 'fx-pop');
    }
    if (prevStatus[r.p] && prevStatus[r.p] !== 'done' && r.st.kind === 'done') {
      FX.replay(row.querySelector('.pp-dot'), 'fx-pop');
      FX.replay(document.querySelector(`#hud-avatars [data-player="${r.p}"]`), 'fx-pop');
    }
  });
  state.lastScores = Object.fromEntries(rows.map(r => [r.p, r.s]));
  state.lastStatus = Object.fromEntries(rows.map(r => [r.p, r.st.kind]));
}

function hideMatchPanel() {
  document.body.classList.remove('in-match');
  closePlayersPanel();
  ['hud-avatars', 'hud-phases', 'pp-list'].forEach(id => document.getElementById(id).innerHTML = '');
  const line = document.getElementById('hud-action');
  line.textContent = ''; line.dataset.text = '';
  state.lastScores = {};
  state.lastStatus = {};
}

// ── Gaveta do painel (celular)
function openPlayersPanel() { document.body.classList.add('pp-open'); }
function closePlayersPanel() { document.body.classList.remove('pp-open'); }

// Elemento visível que representa o jogador (painel no computador, avatar da barra no celular)
function playerAnchor(p) {
  const seat = document.querySelector(`#table-stage .ds-seat[data-player="${p}"] .av`);
  if (seat) return seat; // a cadeira na mesa, quando ela está na tela
  return [...document.querySelectorAll(`[data-player="${p}"]`)].find(el => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.right > 0 && r.left < window.innerWidth;
  });
}
