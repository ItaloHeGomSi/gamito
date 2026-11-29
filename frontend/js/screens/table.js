// ══════════════════════════════════
// MESA — fica na tela durante a partida inteira, estilo pôquer:
//   • todos sentados em volta (você sempre embaixo), o host é o dealer "D";
//   • cada cadeira mostra pontos e o status da fase (anel dourado = precisa agir, verde = já fez);
//   • o centro da mesa mostra o que está acontecendo (roleta, tema da rodada, campeão);
//   • na fase de dicas o baralho distribui uma carta para cada um, que fica na frente da cadeira
//     e ganha um ✓ quando a dica é enviada; no fim da rodada as cartas voltam para o baralho;
//   • nos palpites as dicas ficam abertas no centro (A, B, C…), com o seu chute de autor e o seu ⭐;
//   • na revelação: a melhor dica brilha, cada dica vai até quem escreveu, as cartas viram
//     mostrando o número e as fichas voam para quem pontuou;
//   • no fim de jogo, holofote no campeão com as fichas empilhadas.
// Com 7 ou mais jogadores a mesa fica mais compacta.
// As ações de cada fase ficam no painel abaixo da mesa (as telas de sempre).
// Em tela larga (computador, notebook, tablet deitado) as ações vão para a coluna da esquerda
// e a mesa ocupa todo o resto da tela; o placar completo abre pelo botão "Placar".
// ══════════════════════════════════
const TABLE_T = {
  seatPop:110,   // intervalo entre cada jogador sentando (1ª rodada)
  dealGap:200,   // intervalo entre cada carta distribuída
  flight:460,    // voo de cada carta
  showMine:650,  // tempo destacando a sua carta
  handoff:700,   // a sua carta indo até o painel
  collect:420    // cartas voltando para o baralho
};
const PHASE_NAMES = { playing:'Dicas', guessing:'Palpites', reveal:'Resultado' };
const REVEAL_CENTER = ['⭐ Melhor dica', 'Quem escreveu?', 'Os números', 'Pontos da rodada'];

const Table = {
  el:null, geo:null, key:'', order:[], seats:{}, cards:{}, timers:[],
  dealing:false, dealtRound:null, popUntil:0, data:null, lastScores:{}, lastKind:{}, centerKey:'',
  tiles:[], tilesRound:null, tileStage:-1, tilesReadyAt:0, chipsUntil:0, res:null, gridTop:0,

  // ── Monta a mesa (uma vez por partida)
  ensure() {
    if (this.el) return;
    const el = document.createElement('div');
    el.className = 'table-stage';
    el.id = 'table-stage';
    el.innerHTML = `
      <div class="ds-table"></div>
      <div class="tb-center" aria-live="polite"><div class="tb-c-top"></div><div class="tb-c-main"></div><div class="tb-c-sub"></div></div>
      <div class="ds-deck"></div>
      <button class="tb-board" onclick="openPlayersPanel()" aria-label="Ver placar">👥 Placar</button>
      <button class="tb-skip" hidden>Pular ›</button>`;
    document.body.appendChild(el);
    el.querySelector('.tb-skip').onclick = () => this.skipDeal();
    this.el = el;
    if (!this.onResize) {
      this.onResize = () => { if (this.el && this.data) { this.key = ''; this.render(this.data); } };
      window.addEventListener('resize', this.onResize);
    }
  },

  hide() {
    this.clearTimers();
    if (this.el) this.el.remove();
    Object.assign(this, { el:null, geo:null, key:'', order:[], seats:{}, cards:{}, dealing:false, dealtRound:null,
                          popUntil:0, data:null, lastScores:{}, lastKind:{}, centerKey:'',
                          tiles:[], tilesRound:null, tileStage:-1, tilesReadyAt:0, chipsUntil:0, res:null, gridTop:0 });
    document.body.classList.remove('on-table', 'table-wide');
    const real = document.getElementById('card-flip-wrap');
    if (real) real.style.visibility = '';
  },

  // ── Atualiza tudo a cada mudança na sala
  render(data) {
    const status = data?.status;
    if (!status || status === 'lobby') return this.hide();
    const first = !this.el;
    this.ensure();
    this.data = data;
    document.body.classList.add('on-table');
    const ids = playerList(data.players);
    this.layout(ids, first && (data.round || 1) === 1);
    this.updateCards(data);
    this.updateCenter(data);
    this.updateSeats(data, ids);
  },

  // ── Geometria
  //   tela larga: mesa à direita ocupando toda a altura, ações numa coluna à esquerda;
  //   celular / tela em pé: faixa abaixo da barra de jogo (e ao lado do painel de jogadores, se ele estiver fixo)
  layout(ids, popIn) {
    const vw = window.innerWidth, vh = window.innerHeight;
    const wide = vw >= 820 && vw >= vh * 1.2;
    document.body.classList.toggle('table-wide', wide);
    const desk = !wide && vw >= 1000;
    const hudB = Math.round(document.getElementById('hud').getBoundingClientRect().bottom);
    const avail = vh - hudB;
    const many = ids.length >= 7; // com muita gente a mesa precisa de mais altura para as cadeiras não se encostarem
    let left, W, H;
    if (wide) {
      const sheetW = Math.round(Math.max(340, Math.min(460, vw * .34)));
      document.body.style.setProperty('--sheet-w', sheetW + 'px');
      left = sheetW; W = vw - left; H = avail;
    } else {
      left = desk ? Math.round(document.getElementById('players-panel').getBoundingClientRect().right) : 0;
      W = vw - left;
      H = Math.round(Math.max(many ? 300 : 240, Math.min(desk ? 380 : many ? 340 : 320, avail * (desk ? .48 : many ? .5 : .42))));
    }
    const key = `${ids.join(',')}|${W}|${H}|${left}|${hudB}|${state.myPlayerNum}|${wide}`;
    if (key === this.key) return;
    this.key = key;

    Object.assign(this.el.style, { left:left + 'px', top:hudB + 'px', width:W + 'px', height:H + 'px' });
    document.body.style.setProperty('--table-bottom', (hudB + H) + 'px');
    document.body.style.setProperty('--table-top', hudB + 'px');
    this.el.classList.toggle('many', many);
    this.el.classList.toggle('wide', wide);
    // Cadeiras numa elipse em volta da mesa; a mesa fica um pouco para dentro delas
    const seatH = wide ? 52 : 44;
    let srx = Math.min(W / 2 - (many ? 33 : wide ? 52 : 40), wide ? 620 : 400);
    let sry = (H - 32 - seatH) / 2;
    if (wide) sry = Math.min(sry, srx * .78);   // não deixa a mesa virar um círculo alto demais
    const cx = W / 2, cy = wide ? Math.round((H - seatH + 32) / 2) : 32 + sry;
    const tw = (srx - 22) * 2, th = (sry - 24) * 2;
    this.geo = { cx, cy, rx:srx, ry:sry, W, H, wide,
                 cardIn: wide ? [74, 68] : [56, 48],    // carta virada: quanto entra da cadeira para a mesa
                 tileIn: wide ? [84, 84] : [60, 60] };  // dica revelada na frente da cadeira
    Object.assign(this.el.querySelector('.ds-table').style, { left:(cx - tw / 2) + 'px', top:(cy - th / 2) + 'px', width:tw + 'px', height:th + 'px' });
    const center = this.el.querySelector('.tb-center');
    Object.assign(center.style, { left:cx + 'px', top:cy + 'px', width:Math.round(tw * .44) + 'px' });
    Object.assign(this.el.querySelector('.ds-deck').style, { left:cx + 'px', top:cy + 'px' });

    // Você na posição 0 (embaixo); os demais em sentido horário
    const me = state.myPlayerNum;
    const k0 = Math.max(0, ids.indexOf(me));
    this.order = ids.slice(k0).concat(ids.slice(0, k0));
    Object.keys(this.seats).map(Number).forEach(p => {
      if (!ids.includes(p)) { this.seats[p].remove(); delete this.seats[p]; }
    });
    this.order.forEach((p, k) => {
      let s = this.seats[p];
      if (!s) {
        s = document.createElement('div');
        s.className = `ds-seat tb-seat${p === me ? ' me' : ''}`;
        s.dataset.player = p;
        s.innerHTML = `
          <span class="tb-av-wrap"><span class="av" style="--pc:${playerColor(p)}">${esc(initial(p))}</span><span class="tb-badge"></span></span>
          <span class="ds-name"></span>
          <span class="ds-chips"><b>0</b> pts</span>
          ${p === 1 ? '<span class="ds-dealer" title="Dealer (host)">D</span>' : ''}`;
        s.onclick = openPlayersPanel;
        this.el.appendChild(s);
        this.seats[p] = s;
        const delay = popIn ? 150 + k * TABLE_T.seatPop : 30;
        this.popUntil = Math.max(this.popUntil, Date.now() + delay + 300);
        this.at(delay, () => s.classList.add('in'));
      }
      const ps = this.pos(k, 1);
      const edge = many ? 32 : 38;
      s.style.left = Math.max(edge, Math.min(W - edge, ps.x)) + 'px';
      s.style.top = ps.y + 'px';
    });
    Object.entries(this.cards).forEach(([p, c]) => this.placeCard(c, +p));
    this.el.classList.toggle('big', W >= 700 || wide);
    if (this.tiles.length && this.data) this.arrangeTiles(this.data, this.tileStage);
  },

  // Ponto na elipse da mesa (θ = 90° é embaixo); f = 1 na borda, menor = mais para dentro
  pos(k, f, rx = this.geo.rx, ry = this.geo.ry) {
    const { cx, cy } = this.geo;
    const a = Math.PI / 2 + k * 2 * Math.PI / Math.max(1, this.order.length);
    return { x: cx + rx * f * Math.cos(a), y: cy + ry * f * Math.sin(a), a };
  },

  // ── Cadeiras: nome, pontos (animados) e status da fase
  updateSeats(data, ids) {
    const scores = data.scores || {};
    const me = state.myPlayerNum;
    const top = topScore(scores);
    const final = data.status === 'final';
    this.el.classList.toggle('final', final);
    ids.forEach(p => {
      const s = this.seats[p];
      if (!s) return;
      const champ = final && top > 0 && (scores['p' + p] || 0) === top;
      if (champ && !s.classList.contains('champ')) this.crown(s, scores['p' + p] || 0);
      if (!champ) s.querySelectorAll('.tb-stack').forEach(x => x.remove());
      s.classList.toggle('champ', champ);
      const st = playerStatus(p, data);
      s.classList.remove('st-acting', 'st-done', 'st-idle');
      s.classList.add('st-' + st.kind);
      s.title = `${playerLabel(p)}${st.text ? ' — ' + st.text : ''}`;
      s.querySelector('.ds-name').textContent = p === me ? 'Você' : playerLabel(p);
      const v = scores['p' + p] || 0;
      s.classList.toggle('lead', top > 0 && v === top);
      const b = s.querySelector('.ds-chips b');
      const prev = this.lastScores[p];
      if (prev !== undefined && prev !== v) {
        const wait = Math.max(0, this.chipsUntil - Date.now()); // espera as fichas chegarem
        FX.countUp(b, prev, v, { duration:900, delay:wait });
        this.at(wait, () => { if (v > prev) FX.floatText(b, `+${v - prev}`); FX.replay(s, 'fx-pop'); });
      } else if (prev === undefined) b.textContent = v;
      if (this.lastKind[p] && this.lastKind[p] !== 'done' && st.kind === 'done') FX.replay(s, 'fx-pop');
      this.lastScores[p] = v;
      this.lastKind[p] = st.kind;
    });
  },

  // Fim de jogo: fichas caem uma a uma formando a pilha do campeão
  crown(seat, score) {
    const stack = document.createElement('span');
    stack.className = 'tb-stack';
    const n = Math.max(3, Math.min(10, score));
    for (let i = 0; i < n; i++) {
      const ch = document.createElement('i');
      ch.style.bottom = (i * 4) + 'px';
      ch.style.animationDelay = (300 + i * 110) + 'ms';
      stack.appendChild(ch);
    }
    seat.appendChild(stack);
    FX.replay(seat, 'fx-pop');
  },

  // ── Centro da mesa: o que está acontecendo agora
  updateCenter(data) {
    const st = data.status, round = data.round || 1;
    let top = '', main = '', sub = '', cls = '';
    if (st === 'theme-pick') {
      top = `Rodada ${round} · Tema`;
      const gIdx = data.pendingGroup ?? state.groupIdx;
      if (data.spinning) { main = '🎰 Girando a roleta...'; cls = 'spin'; }
      else if (data.pendingTheme != null) {
        const th = themeGroup(gIdx).themes[data.pendingTheme];
        main = th?.name || ''; sub = 'tema escolhido · falta confirmar';
      } else if (data.pendingGroup != null) {
        main = GROUP_LABELS[gIdx]; sub = `${playerLabel(1)} está escolhendo o tema`;
      } else {
        main = 'Escolhendo o tema'; sub = `${playerLabel(1)} vai girar a roleta`;
      }
    } else if (st === 'final') {
      const scores = data.scores || {};
      const best = topScore(scores);
      const champs = playerList(data.players).filter(p => (scores['p' + p] || 0) === best);
      top = 'Fim de jogo'; main = `🏆 ${champs.map(p => playerLabel(p)).join(' e ')}`; sub = `${best} pontos`; cls = 'final';
    } else {
      const th = (data.selectedGroup != null && data.selectedTheme != null)
        ? themeGroup(data.selectedGroup).themes[data.selectedTheme] : state.theme;
      const stage = st === 'reveal' ? (data.revealStage || 1) : 0;
      top = stage ? REVEAL_CENTER[stage - 1] : `Rodada ${round} · ${PHASE_NAMES[st] || ''}`;
      main = th?.name || '';
      sub = th ? `${th.min}  ⟷  ${th.max}` : '';
      // Com as dicas no centro, só o título fica, logo acima delas
      if (st === 'guessing' || stage === 1) { cls = 'compact'; main = ''; sub = ''; }
      else if (stage >= 2) { cls = 'seated'; sub = ''; }
    }
    const c = this.el.querySelector('.tb-center');
    c.style.top = (cls === 'compact' && this.gridTop ? this.gridTop - 13 : this.geo.cy) + 'px';
    const key = [top, main, sub].join('|');
    if (key === this.centerKey) return;
    this.centerKey = key;
    c.className = `tb-center ${cls}`;
    c.querySelector('.tb-c-top').textContent = top;
    c.querySelector('.tb-c-main').textContent = main;
    c.querySelector('.tb-c-sub').textContent = sub;
    FX.replay(c, 'fx-swap');
  },

  // ── Cartas na frente de cada cadeira
  updateCards(data) {
    const st = data.status, round = data.round || 1;
    if (st === 'theme-pick' || st === 'final') return this.collect();
    if (st === 'guessing' || st === 'reveal') {
      // As cartas viradas voltam ao centro e saem embaralhadas como dicas abertas
      if (Object.keys(this.cards).length) this.tilesReadyAt = Date.now() + this.gather();
      this.dealtRound = round;
      return this.updateTiles(data);
    }
    if (this.dealing || this.dealtRound !== round) return; // a distribuição começa ao entrar na fase de dicas (deal)
    Object.entries(this.cards).forEach(([p, c]) => {
      c.classList.toggle('sent', st === 'playing' && !!data.hints?.[p]);
    });
  },

  roundIds(data) {
    const rp = state.roundPlayers.length ? state.roundPlayers : playerList(data.players);
    return this.order.filter(p => rp.includes(p));
  },

  addCard(p) {
    if (this.cards[p]) return this.cards[p];
    const c = document.createElement('div');
    c.className = `ds-card tb-card${p === state.myPlayerNum ? ' my' : ''}`;
    this.el.appendChild(c);
    this.cards[p] = c;
    this.placeCard(c, p);
    return c;
  },

  placeCard(c, p) {
    const k = this.order.indexOf(p);
    if (k < 0) { c.remove(); delete this.cards[p]; return; }
    // A carta fica na mesa, entre a cadeira e o centro
    const { rx, ry } = this.geo;
    const land = this.pos(k, 1, rx - this.geo.cardIn[0], ry - this.geo.cardIn[1]);
    const rot = ((p * 37) % 24 - 12) + (land.a * 180 / Math.PI - 90);
    c.style.left = land.x + 'px';
    c.style.top = land.y + 'px';
    c.style.transform = `translate(-50%,-50%) rotate(${rot}deg)`;
    c.dataset.rot = rot;
    c.style.setProperty('--r', rot + 'deg');
  },

  removeCards() {
    Object.values(this.cards).forEach(c => c.remove());
    this.cards = {};
  },

  // ── Distribuição no começo da fase de dicas. Retorna true se animou.
  deal(data) {
    this.render(data);
    this.clearTimers();
    this.el.querySelectorAll('.tb-seat').forEach(s => s.classList.add('in'));
    this.removeCards();
    this.dealtRound = data.round || 1;
    const players = this.roundIds(data);
    const me = state.myPlayerNum;
    if (FX.reduced() || !players.includes(me)) {
      players.forEach(p => this.addCard(p));
      this.updateCards(data);
      return false;
    }
    this.dealing = true;
    this.el.classList.add('dealing');
    this.el.querySelector('.tb-skip').hidden = false;
    const real = document.getElementById('card-flip-wrap');
    if (real) real.style.visibility = 'hidden'; // a carta de verdade aparece quando a sua "chegar"

    // Começa à esquerda do dealer (host) e termina nele
    const n = this.order.length;
    const hostK = Math.max(0, this.order.indexOf(1));
    const seq = players.slice().sort((a, b) =>
      ((this.order.indexOf(a) - hostK - 1 + n) % n) - ((this.order.indexOf(b) - hostK - 1 + n) % n));
    const { cx, cy } = this.geo;
    const deck = this.el.querySelector('.ds-deck');
    let t = Math.max(350, this.popUntil - Date.now() + 150);
    seq.forEach((p, j) => this.at(t + j * TABLE_T.dealGap, () => {
      const c = this.addCard(p);
      const rot = +c.dataset.rot;
      const dx = cx - parseFloat(c.style.left), dy = cy - parseFloat(c.style.top);
      c.animate([
        { transform:`translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${rot - 360}deg) scale(.9)` },
        { transform:`translate(-50%,-50%) rotate(${rot}deg)` }
      ], { duration:TABLE_T.flight, easing:'cubic-bezier(.2,.75,.25,1)' });
      FX.replay(deck, 'ds-deal');
      this.at(TABLE_T.flight, () => FX.replay(this.seats[p], 'fx-pop'));
    }));
    t += seq.length * TABLE_T.dealGap + TABLE_T.flight + 100;

    // A sua carta brilha e uma cópia desliza até o painel
    this.at(t, () => {
      const mine = this.cards[me];
      if (!mine) return;
      mine.classList.add('mine');
      const lbl = document.createElement('div');
      lbl.className = 'ds-mine-label';
      lbl.style.left = mine.style.left;
      lbl.style.top = (parseFloat(mine.style.top) - 44) + 'px';
      lbl.textContent = 'sua carta';
      this.el.appendChild(lbl);
    });
    t += TABLE_T.showMine;
    this.at(t, () => this.handoff());
    return true;
  },

  handoff() {
    const mine = this.cards[state.myPlayerNum];
    const target = document.getElementById('card-flip-wrap');
    const r = target?.getBoundingClientRect();
    if (!mine || !r || r.top > window.innerHeight - 40 || r.bottom < 0) return this.finishDeal(true);
    const from = mine.getBoundingClientRect();
    const fly = document.createElement('div');
    fly.className = 'ds-card tb-fly';
    document.body.appendChild(fly);
    fly.animate([
      { left:from.left + 'px', top:from.top + 'px', width:from.width + 'px', height:from.height + 'px', transform:`rotate(${(+mine.dataset.rot) % 360}deg)`, borderRadius:'5px' },
      { left:r.left + 'px', top:r.top + 'px', width:r.width + 'px', height:r.height + 'px', transform:'rotate(0deg)', borderRadius:'18px' }
    ], { duration:TABLE_T.handoff, easing:'cubic-bezier(.3,.7,.2,1)', fill:'forwards' }).onfinish = () => {
      fly.remove();
      this.finishDeal(false);
    };
  },

  skipDeal() {
    this.clearTimers();
    if (!this.el) return;
    this.el.querySelectorAll('.tb-seat').forEach(s => s.classList.add('in'));
    if (this.data) this.roundIds(this.data).forEach(p => this.addCard(p));
    Object.values(this.cards).forEach(c => c.getAnimations().forEach(a => a.finish()));
    this.finishDeal(true);
  },

  finishDeal(replayReal) {
    this.dealing = false;
    const real = document.getElementById('card-flip-wrap');
    if (real) { real.style.visibility = ''; if (replayReal) FX.replay(real, 'deal-in'); }
    if (!this.el) return;
    this.el.classList.remove('dealing');
    this.el.querySelector('.tb-skip').hidden = true;
    this.el.querySelectorAll('.ds-mine-label').forEach(l => l.remove());
    Object.values(this.cards).forEach(c => c.classList.remove('mine'));
    if (this.data) this.updateCards(this.data);
  },

  // ── Fim da rodada: as cartas voltam para o baralho
  collect() {
    this.dealtRound = null;
    this.clearTiles();
    this.gather();
  },

  // Cartas viradas voltam ao baralho; retorna quanto tempo leva
  gather() {
    const cards = Object.values(this.cards);
    this.cards = {};
    if (!cards.length) return 0;
    if (FX.reduced()) { cards.forEach(c => c.remove()); return 0; }
    const { cx, cy } = this.geo;
    this.el.classList.add('collecting');
    cards.forEach((c, i) => {
      const dx = cx - parseFloat(c.style.left), dy = cy - parseFloat(c.style.top);
      c.classList.remove('sent');
      c.animate([
        { transform:c.style.transform },
        { transform:`translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(0deg) scale(.9)` }
      ], { duration:TABLE_T.collect, delay:i * 60, easing:'cubic-bezier(.5,0,.75,0)', fill:'forwards' }).onfinish = () => c.remove();
    });
    const total = TABLE_T.collect + cards.length * 60;
    this.at(total + 200, () => this.el?.classList.remove('collecting'));
    return total;
  },

  // ══ Dicas abertas na mesa (palpites e revelação) ══
  updateTiles(data) {
    const cards = toArr(data.cards);
    if (!cards.length) return;
    const round = data.round || 1;
    if (this.tilesRound !== round || this.tiles.length !== cards.length) this.buildTiles(cards, round);
    const stage = data.status === 'reveal' ? (data.revealStage || 1) : 0;
    this.res = scoreRound(cards, data.guesses || {}, state.roundPlayers, state.playerNumbers);
    const wait = this.tilesReadyAt - Date.now();
    if (wait > 0) this.at(wait, () => this.arrangeTiles(this.data, stage));
    else this.arrangeTiles(data, stage);
  },

  buildTiles(cards, round) {
    this.clearTiles(true);
    this.tilesRound = round;
    this.tileStage = -1;
    const { cx, cy } = this.geo;
    this.tiles = cards.map((c, ci) => {
      const t = document.createElement('div');
      t.className = `tb-tile hidden${c.h ? '' : ' empty'}`;
      t.style.left = cx + 'px'; t.style.top = cy + 'px';
      t.innerHTML = `<div class="tt-inner">
          <div class="tt-front"><b class="tt-l">${LETTERS[ci]}</b><span class="tt-h">${c.h ? esc(c.h) : '—'}</span></div>
          <div class="tt-back"><span class="tt-n"></span><b class="tt-l2">${LETTERS[ci]}</b></div>
        </div>
        <span class="tt-votes"></span><span class="tt-guess av" hidden></span>`;
      this.el.appendChild(t);
      return t;
    });
    if (this.tilesReadyAt < Date.now()) this.tilesReadyAt = Date.now() + 60;
  },

  clearTiles(now) {
    const tiles = this.tiles;
    this.tiles = []; this.tilesRound = null; this.tileStage = -1; this.gridTop = 0;
    if (!tiles.length) return;
    if (now || FX.reduced()) { tiles.forEach(t => t.remove()); return; }
    const { cx, cy } = this.geo;
    tiles.forEach((t, i) => {
      t.style.transitionDelay = (i * 50) + 'ms';
      t.classList.remove('flipped', 'best');
      Object.assign(t.style, { left:cx + 'px', top:cy + 'px' });
      t.classList.add('hidden');
      setTimeout(() => t.remove(), 900 + i * 50);
    });
  },

  // Posições no centro, em fileiras
  gridSlots(n) {
    const { cx, cy, rx, ry } = this.geo;
    const iw = (rx - 22) * 2 * .72, ih = (ry - 24) * 2 * .6;
    const cols = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : 5;
    const rows = Math.ceil(n / cols), gap = 6;
    const big = this.geo.wide;
    const w = Math.min(big ? 150 : 104, (iw - gap * (cols - 1)) / cols);
    const h = Math.min(w * .8, (ih - gap * (rows - 1)) / rows, big ? 112 : 80);
    const gy = cy + 8;
    this.gridTop = gy - (rows * h + (rows - 1) * gap) / 2;
    return Array.from({ length:n }, (_, i) => {
      const r = Math.floor(i / cols), col = i % cols;
      const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
      return { x: cx + (col - (inRow - 1) / 2) * (w + gap), y: gy + (r - (rows - 1) / 2) * (h + gap), w, h };
    });
  },

  arrangeTiles(data, stage) {
    if (!this.el || !this.tiles.length || !this.res) return;
    const prev = this.tileStage;
    this.tileStage = stage;
    const cards = toArr(data.cards);
    const me = state.myPlayerNum;
    const { stats, bestCards, correctPos } = this.res;
    const my = data.guesses?.[me];
    const slots = this.gridSlots(this.tiles.length);
    const { rx, ry, W } = this.geo;
    const few = this.order.length < 7;
    const wide = this.geo.wide;
    const sw = wide ? (few ? 50 : 40) : W >= 700 ? (few ? 40 : 34) : (few ? 32 : 25);   // tamanho na frente da cadeira
    const sh = wide ? (few ? 68 : 54) : W >= 700 ? (few ? 54 : 46) : (few ? 44 : 34);
    this.tiles.forEach((t, ci) => {
      const c = cards[ci];
      if (!c) return;
      const k = this.order.indexOf(c.p);
      const atSeat = stage >= 2 && k >= 0;
      const appearing = t.classList.contains('hidden');
      t.classList.remove('hidden');
      t.classList.toggle('at-seat', atSeat);
      t.classList.toggle('best', stage === 1 && bestCards.includes(ci));
      t.classList.toggle('is-me', c.p === me);
      t.querySelector('.tt-votes').textContent = stage === 1 && stats[ci].votes ? `⭐ ${stats[ci].votes}` : '';
      // Seu chute de autor: certo ou errado (a partir da etapa 2)
      let mark = '';
      if (stage >= 2 && my && c.p !== me && c.h) mark = Number(my.authors?.['c' + ci]) === c.p ? 'ok' : 'bad';
      t.classList.toggle('ok', mark === 'ok');
      t.classList.toggle('bad', mark === 'bad');
      // O número só entra na página quando é revelado
      if (stage >= 3) t.querySelector('.tt-n').textContent = numberOf(c.p);
      const inner = t.querySelector('.tt-inner');
      inner.style.transitionDelay = stage >= 3 && prev === 2 ? (correctPos[ci] * 180) + 'ms' : '0ms';
      t.classList.toggle('flipped', stage >= 3 && atSeat);
      let x, y, w, h;
      if (atSeat) { const s = this.pos(k, 1, rx - this.geo.tileIn[0], ry - this.geo.tileIn[1]); x = s.x; y = s.y; w = sw; h = sh; }
      else { ({ x, y, w, h } = slots[ci]); }
      t.style.transitionDelay = appearing ? (ci * 70) + 'ms' : (stage === 2 && prev === 1) ? (ci * 160) + 'ms' : '0ms';
      Object.assign(t.style, { left:x + 'px', top:y + 'px', width:w + 'px', height:h + 'px' });
      t.classList.toggle('narrow', !atSeat && w < 50);
    });
    this.markGuesses();
    if (stage === 4 && prev === 3) this.flyChips(data);
    this.centerKey = '';
    if (this.data) this.updateCenter(this.data);
  },

  // Palpites: mostra na mesa o seu chute de autor e o seu voto (só na sua tela)
  markGuesses() {
    const show = this.tileStage === 0;
    this.tiles.forEach((t, ci) => {
      const g = show ? state.guessAuthors?.[ci] : null;
      const m = t.querySelector('.tt-guess');
      m.hidden = !g;
      if (g) { m.textContent = initial(g); m.style.setProperty('--pc', playerColor(g)); }
      t.classList.toggle('voted', show && state.guessVote === ci);
    });
  },

  // Etapa 4: fichas saem do centro para quem pontuou
  flyChips(data) {
    if (FX.reduced()) return;
    const rp = data.roundPoints || {};
    const { cx, cy } = this.geo;
    let j = 0;
    this.order.forEach(p => {
      const tot = rp['p' + p]?.total || 0, s = this.seats[p];
      if (!tot || !s) return;
      const tx = parseFloat(s.style.left), ty = parseFloat(s.style.top) - 10;
      for (let i = 0; i < Math.min(tot, 6); i++) this.at(j++ * 90, () => {
        if (!this.el) return;
        const ch = document.createElement('div');
        ch.className = 'tb-chip';
        ch.style.left = cx + 'px'; ch.style.top = cy + 'px';
        this.el.appendChild(ch);
        ch.animate([
          { transform:'translate(-50%,-50%) scale(.5)', opacity:0 },
          { transform:'translate(-50%,-50%) scale(1.1)', opacity:1, offset:.2 },
          { transform:`translate(calc(-50% + ${tx - cx}px), calc(-50% + ${ty - cy}px)) scale(.9)`, opacity:1 }
        ], { duration:650, easing:'cubic-bezier(.3,.7,.3,1)' }).onfinish = () => ch.remove();
      });
    });
    this.chipsUntil = Date.now() + j * 90 + 650;
  },

  at(ms, fn) { this.timers.push(setTimeout(fn, ms)); },
  clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }
};
