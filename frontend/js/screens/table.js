// ══════════════════════════════════
// MESA — fica na tela durante a partida inteira, estilo pôquer:
//   • todos sentados em volta (você sempre embaixo), o host é o dealer "D";
//   • cada cadeira mostra pontos e o status da fase (anel dourado = precisa agir, verde = já fez);
//   • o centro da mesa mostra o que está acontecendo (roleta, tema da rodada, campeão);
//   • na fase de dicas o baralho distribui uma carta para cada um, que fica na frente da cadeira
//     e ganha um ✓ quando a dica é enviada; no fim da rodada as cartas voltam para o baralho.
// As ações de cada fase ficam no painel abaixo da mesa (as telas de sempre).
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

const Table = {
  el:null, geo:null, key:'', order:[], seats:{}, cards:{}, timers:[],
  dealing:false, dealtRound:null, popUntil:0, data:null, lastScores:{}, lastKind:{}, centerKey:'',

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
                          popUntil:0, data:null, lastScores:{}, lastKind:{}, centerKey:'' });
    document.body.classList.remove('on-table');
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
    this.updateSeats(data, ids);
    this.updateCenter(data);
    this.updateCards(data);
  },

  // ── Geometria: faixa abaixo da barra de jogo (e ao lado do painel, no computador)
  layout(ids, popIn) {
    const desk = window.innerWidth >= 1000;
    const hudB = Math.round(document.getElementById('hud').getBoundingClientRect().bottom);
    const left = desk ? Math.round(document.getElementById('players-panel').getBoundingClientRect().right) : 0;
    const W = window.innerWidth - left;
    const avail = window.innerHeight - hudB;
    const H = Math.round(Math.max(240, Math.min(desk ? 380 : 320, avail * (desk ? .48 : .42))));
    const key = `${ids.join(',')}|${W}|${H}|${left}|${hudB}|${state.myPlayerNum}`;
    if (key === this.key) return;
    this.key = key;

    Object.assign(this.el.style, { left:left + 'px', top:hudB + 'px', width:W + 'px', height:H + 'px' });
    document.body.style.setProperty('--table-bottom', (hudB + H) + 'px');
    // Cadeiras numa elipse em volta da mesa; a mesa fica um pouco para dentro delas
    const srx = Math.min(W / 2 - 40, 400), sry = (H - 32 - 44) / 2;
    const cx = W / 2, cy = 32 + sry;
    const tw = (srx - 22) * 2, th = (sry - 24) * 2;
    this.geo = { cx, cy, rx:srx, ry:sry, W, H };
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
      s.style.left = Math.max(38, Math.min(W - 38, ps.x)) + 'px';
      s.style.top = ps.y + 'px';
    });
    Object.entries(this.cards).forEach(([p, c]) => this.placeCard(c, +p));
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
    ids.forEach(p => {
      const s = this.seats[p];
      if (!s) return;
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
        FX.countUp(b, prev, v, { duration:900 });
        if (v > prev) FX.floatText(b, `+${v - prev}`);
        FX.replay(s, 'fx-pop');
      } else if (prev === undefined) b.textContent = v;
      if (this.lastKind[p] && this.lastKind[p] !== 'done' && st.kind === 'done') FX.replay(s, 'fx-pop');
      this.lastScores[p] = v;
      this.lastKind[p] = st.kind;
    });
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
      top = `Rodada ${round} · ${PHASE_NAMES[st] || ''}`;
      main = th?.name || '';
      sub = th ? `${th.min}  ⟷  ${th.max}` : '';
    }
    const key = [top, main, sub].join('|');
    if (key === this.centerKey) return;
    this.centerKey = key;
    const c = this.el.querySelector('.tb-center');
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
    if (!this.dealing && this.dealtRound !== round) {
      if (st === 'playing') return; // a distribuição começa ao entrar na fase de dicas (deal)
      this.dealtRound = round;      // entrou no meio da rodada: as cartas já estão na mesa
      this.roundIds(data).forEach(p => this.addCard(p));
    }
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
    const land = this.pos(k, 1, rx - 56, ry - 48);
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
    const cards = Object.values(this.cards);
    this.cards = {};
    if (!cards.length) return;
    if (FX.reduced()) { cards.forEach(c => c.remove()); return; }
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
    this.at(TABLE_T.collect + cards.length * 60 + 200, () => this.el?.classList.remove('collecting'));
  },

  at(ms, fn) { this.timers.push(setTimeout(fn, ms)); },
  clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }
};
