// ══════════════════════════════════
// REVELAÇÃO — 1) melhor dica  2) autores  3) números  4) pontuação
// O host avança cada etapa para todos ao mesmo tempo.
// ══════════════════════════════════
async function revealResults() {
  if (!state.isHost) return;
  const d = await Rooms.get(state.gameCode);
  if (!d || d.status !== 'guessing') return;
  const rp = state.roundPlayers;
  const missing = rp.filter(p => !d.guesses?.[p]).length;
  if (missing && !confirm(`${missing} jogador(es) ainda não enviaram o palpite (vão ficar sem pontos de palpite). Revelar mesmo assim?`)) return;

  // Calcula os pontos agora, mas o placar só muda na etapa 4 (para não estragar a surpresa)
  const { pts } = scoreRound(toArr(d.cards), d.guesses || {}, rp, state.playerNumbers);
  await Rooms.revealResults(state.gameCode, pts);
}

async function advanceReveal() {
  if (!state.isHost) return;
  await Rooms.advanceReveal(state.gameCode);
}

const REVEAL_STEPS = ['⭐ Melhor', 'Autores', 'Números', 'Pontos'];
function renderReveal(data) {
  const cards = toArr(data.cards);
  const guesses = data.guesses || {};
  const stage = data.revealStage || 1;
  const me = state.myPlayerNum;
  const my = guesses[me];
  const myAuthors = my?.authors || {};
  const myOrder = my ? toArr(my.order).map(Number) : [];
  const { stats, correctOrder, bestCards, maxVotes, worstCard, duo } = scoreRound(cards, guesses, state.roundPlayers, state.playerNumbers);

  document.getElementById('reveal-stepper').innerHTML = REVEAL_STEPS.map((t, i) =>
    `<span class="step ${i+1 === stage ? 'on' : i+1 < stage ? 'done' : ''}">${t}</span>`).join('');
  document.getElementById('results-title').textContent = ['⭐ Melhor dica', 'Quem escreveu?', 'Qual era a ordem?', 'Pontuação da rodada'][stage-1];
  document.getElementById('result-theme-name').textContent = state.theme?.name || '—';
  [1,2,3,4].forEach(k => document.getElementById('reveal-stage-' + k).style.display = k === stage ? 'block' : 'none');
  const stageKey = `${state.round}|${stage}`;
  const newStage = state.lastRevealKey !== stageKey;
  state.lastRevealKey = stageKey;
  if (newStage) FX.replay(document.getElementById('results-title'), 'fx-swap');

  if (stage === 1) {
    const myVote = my && my.vote !== undefined && my.vote !== null ? Number(my.vote) : null;
    let html;
    if (!bestCards.length) {
      html = '<div class="best-note" style="padding:1.5rem 0">Ninguém votou nesta rodada.</div>';
    } else {
      html = bestCards.map((ci, k) => {
        const c = cards[ci];
        const mineBest = c.p === me;
        return `<div class="rv-card best" style="animation-delay:${k*0.15}s">
          <div class="best-star">⭐</div>
          <div class="rv-head" style="justify-content:center"><div class="gc-letter">${LETTERS[ci]}</div></div>
          <div class="best-hint">“${esc(c.h)}”</div>
          <div class="rv-meta" style="justify-content:center">
            <span class="chip gold">${maxVotes} voto${maxVotes>1?'s':''}</span>
            ${mineBest ? '<span class="chip ok">É a sua! +1 ponto</span>' : ''}
          </div>
        </div>`;
      }).join('') + `<div class="best-note" style="margin:.4rem 0 1rem">${bestCards.length > 1 ? 'Empate! Cada autor' : 'O autor'} ganha <strong style="color:var(--gold)">+1 ponto</strong> — quem escreveu é revelado na próxima etapa.</div>`;
    }
    if (worstCard !== null) html += `<div class="best-note worst-note">👎 A dica <strong>${LETTERS[worstCard]}</strong> foi a menos votada: o autor <strong style="color:var(--wrong)">perde 1 ponto</strong>.</div>`;
    // Contagem de votos de todas as cartas
    html += `<div class="section-tag">Votos</div><div class="rv-meta" style="justify-content:center">` +
      cards.map((c, ci) => c.h ? `<span class="chip${bestCards.includes(ci)?' gold':''}${myVote===ci?' ok':''}">${LETTERS[ci]} · ${stats[ci].votes}${myVote===ci?' (seu voto)':''}</span>` : '').join('') + '</div>';
    document.getElementById('reveal-best').innerHTML = html;
  }

  if (stage === 2) {
    // Cartas na mesma ordem embaralhada em que apareceram
    document.getElementById('reveal-authors').innerHTML = cards.map((c, ci) => {
      const mine = c.p === me, s = stats[ci];
      let cls = mine ? 'mine' : '', meta = [];
      if (!mine && c.h && !duo) {
        const guess = Number(myAuthors['c' + ci]) || null;
        if (!my) meta.push('<span class="chip">Você não palpitou</span>');
        else if (guess === c.p) { cls = 'correct'; meta.push('<span class="chip ok">✓ Você acertou</span>'); }
        else { cls = 'wrong'; meta.push(`<span class="chip bad">✗ Você chutou ${guess ? esc(playerLabel(guess)) : '—'}</span>`); }
      }
      if (c.h && s.voters && !duo) {
        meta.push(`<span class="chip">👀 ${s.authHits}/${s.voters} descobriram</span>`);
        if (s.authHits === 0) meta.push('<span class="chip gold">🕵️ Ninguém descobriu!</span>');
      }
      if (bestCards.includes(ci)) meta.unshift('<span class="chip gold">⭐ Melhor dica · +1</span>');
      if (ci === worstCard) meta.unshift('<span class="chip bad">👎 Menos votada · −1</span>');
      return `<div class="rv-card ${cls}" style="animation-delay:${ci*0.1}s">
        <div class="rv-head"><div class="gc-letter">${LETTERS[ci]}</div>${hintHtml(c)}</div>
        <div class="rv-author">✍️ <strong>${esc(playerLabel(c.p))}</strong>${mine?' (Você)':''}</div>
        ${meta.length ? `<div class="rv-meta">${meta.join('')}</div>` : ''}
      </div>`;
    }).join('');
  }

  if (stage === 3) {
    document.getElementById('correct-order-list').innerHTML = correctOrder.map((ci, pos) => {
      const c = cards[ci], mine = c.p === me, s = stats[ci];
      let cls = mine ? 'mine' : '', meta = [];
      if (!mine && c.h && my) {
        const k = myOrder.indexOf(ci);
        if (k === pos) { cls = 'correct'; meta.push('<span class="chip ok">✓ Você acertou a posição</span>'); }
        else { cls = 'wrong'; meta.push(`<span class="chip bad">Você pôs em ${k+1}º</span>`); }
      }
      if (c.h && s.voters) {
        meta.push(`<span class="chip">🎯 ${s.posHits}/${s.voters} acertaram</span>`);
        if (s.posHits * 2 > s.voters) meta.push('<span class="chip gold">💡 Dica clara!</span>');
      }
      return `<div class="rv-card ${cls}" style="animation-delay:${pos*0.1}s">
        <div class="rv-head">
          <div class="rv-pos">${pos+1}º</div>
          <div class="gc-letter">${LETTERS[ci]}</div>
          <div class="gc-hint${c.h?'':' empty'}"><strong style="font-style:normal">${esc(playerLabel(c.p))}</strong>${mine?' (Você)':''}<br>${c.h ? esc(c.h) : '(não enviou dica)'}</div>
          <div class="rv-num" data-n="${numberOf(c.p)}">${numberOf(c.p)}</div>
        </div>
        ${meta.length ? `<div class="rv-meta">${meta.join('')}</div>` : ''}
      </div>`;
    }).join('');
    if (newStage) document.querySelectorAll('#correct-order-list .rv-num').forEach((el, i) =>
      FX.countUp(el, 0, Number(el.dataset.n), { duration:700, delay:250 + i * 100 }));
  }

  if (stage === 4) {
    const rpts = data.roundPoints || {};
    const CATS = duo ? [
      ['best', 'Dica mais votada'],
      ['worst','Dica menos votada'],
      ['pos',  'Posição acertada'],
      ['clear','Dica clara (acertaram a posição)'],
    ] : [
      ['best', 'Dica mais votada'],
      ['worst','Dica menos votada'],
      ['auth', 'Autores acertados (+1 cada)'],
      ['pos',  'Posições acertadas (+1 cada)'],
      ['clear','Dica clara (maioria acertou a posição)'],
      ['disg', 'Disfarce (ninguém descobriu o autor)'],
    ];
    const ids = playerList(data.players).sort((a, b) => (p => p === me ? -1 : 0)(a) - (p => p === me ? -1 : 0)(b) || (rpts['p'+b]?.total||0) - (rpts['p'+a]?.total||0) || a - b);
    document.getElementById('round-breakdown').innerHTML = ids.map(p => {
      const x = rpts['p' + p] || {};
      const items = CATS.map(([k, label]) => {
        const v = x[k] || 0;
        if (k === 'worst' && !v) return '';   // só aparece para quem perdeu
        return `<div class="pt-item ${v > 0 ? 'gain' : v < 0 ? 'loss' : 'zero'}"><span>${label}</span><span class="v">${signed(v)}</span></div>`;
      }).join('');
      return `<div class="pt-card${p===me?' me':''}">
        <div class="pt-head"><span class="pt-name">${esc(playerLabel(p))}${p===me?' (Você)':''}</span><span class="pt-total${(x.total || 0) < 0 ? ' neg' : ''}">${signed(x.total || 0)}</span></div>
        ${items}
      </div>`;
    }).join('');
    document.getElementById('scoreboard-title').textContent = `Placar · meta ${state.target} pontos`;
    renderScoreboard(document.getElementById('scoreboard'), data, true);
    // Totais da rodada contam de 0 até o valor
    if (newStage) document.querySelectorAll('#round-breakdown .pt-total').forEach((el, i) => {
      const n = Number(el.textContent.replace('+', '').replace('−', '-')) || 0;
      if (n > 0) FX.countUp(el, 0, n, { duration:800, delay:300 + i * 150, prefix:'+' });
    });
  }

  // ── Controles
  document.getElementById('reveal-host-controls').style.display = state.isHost ? 'block' : 'none';
  document.getElementById('reveal-guest-controls').style.display = state.isHost ? 'none' : 'block';
  const reached = topScore(data.scores) >= state.target;
  const nextLabel = ['Revelar quem escreveu →', 'Revelar os números →', 'Ver a pontuação →',
                     reached ? 'Ver o campeão 🏆' : `Próxima rodada (${state.round+1}) →`][stage-1];
  const waitLabel = ['Aguardando o host revelar os autores...', 'Aguardando o host revelar os números...',
                     'Aguardando o host mostrar a pontuação...', reached ? 'Alguém chegou a ' + state.target + ' pontos! Aguardando o resultado final...' : 'Aguardando a próxima rodada...'][stage-1];
  if (state.isHost) document.getElementById('reveal-next-btn').textContent = nextLabel;
  else document.getElementById('reveal-wait-msg').textContent = waitLabel;
}

function renderScoreboard(el, data, showDelta) {
  const scores = data.scores || {};
  const me = state.myPlayerNum;
  const ids = playerList(data.players);
  const rows = ids.map(p => ({ p, s: scores['p' + p] || 0, d: data.roundPoints?.['p' + p]?.total || 0 }))
                  .sort((a, b) => b.s - a.s || a.p - b.p);
  const top = rows.length ? rows[0].s : 0;
  el.innerHTML = rows.map((r, i) => {
    const lead = top > 0 && r.s === top;
    return `<div class="sb-row${r.p===me?' me':''}${lead?' lead':''}">
      <div class="sb-rank">${lead ? '👑' : (i+1) + 'º'}</div>
      <div class="sb-name">${esc(playerLabel(r.p))}${r.p===me?' <span style="color:var(--blue);font-size:.72rem">(Você)</span>':''}</div>
      ${showDelta ? `<div class="sb-delta${r.d < 0 ? ' neg' : ''}">${signed(r.d)}</div>` : ''}
      <div class="sb-score">${r.s}</div>
    </div>`;
  }).join('');
}
