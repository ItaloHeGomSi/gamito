// ══════════════════════════════════
// CENA DA MESA — no começo de cada rodada, estilo pôquer:
//   jogadores sentados em volta da mesa (você sempre embaixo), o host é o dealer "D",
//   o baralho no centro distribui uma carta virada para cada um, em sentido horário,
//   e a sua carta desliza até o lugar dela na tela da carta.
// Na 1ª rodada os jogadores "sentam" um a um. Toque em "Pular" para ir direto.
// ══════════════════════════════════
const DEAL = {
  seatPop:110,     // intervalo entre cada jogador sentando (1ª rodada)
  dealGap:230,     // intervalo entre cada carta distribuída
  flight:480,      // duração do voo de cada carta
  showMine:950,    // tempo destacando a sua carta
  handoff:750      // a sua carta indo até a tela da carta
};

const DealScene = {
  el:null, timers:[], running:false,

  // Retorna true se a cena começou (false = animações desligadas ou sem dados)
  play(data) {
    this.stop();
    const ids = state.roundPlayers.length ? state.roundPlayers : playerList(data.players);
    const me = state.myPlayerNum;
    if (FX.reduced() || !ids.includes(me)) return false;
    this.running = true;
    const real = document.getElementById('card-flip-wrap');
    if (real) real.style.visibility = 'hidden'; // a carta de verdade aparece quando a sua carta "chegar"

    // Você na posição 0 (embaixo); os demais seguem em sentido horário
    const k0 = ids.indexOf(me);
    const seats = ids.slice(k0).concat(ids.slice(0, k0));
    const n = seats.length;
    const firstRound = (data.round || 1) === 1;
    const scores = data.scores || {};

    // ── Área livre: abaixo da barra de jogo e ao lado do painel (no computador)
    const hud = document.getElementById('hud').getBoundingClientRect();
    const panel = document.getElementById('players-panel').getBoundingClientRect();
    const panelVisible = panel.width > 0 && panel.left < 5 && getComputedStyle(document.getElementById('players-panel')).visibility === 'visible';
    const area = { left: panelVisible ? panel.right : 0, top: hud.bottom, right: window.innerWidth, bottom: window.innerHeight };
    const aw = area.right - area.left, ah = area.bottom - area.top;
    const tw = Math.min(aw - 120, 760), th = Math.min(ah - 190, 480);
    const cx = area.left + aw / 2, cy = area.top + ah / 2 - 10;
    const rx = tw / 2, ry = th / 2;

    // ── Monta a cena
    const el = document.createElement('div');
    el.className = 'deal-scene';
    el.innerHTML = `
      <div class="ds-table" style="left:${cx - rx}px;top:${cy - ry}px;width:${tw}px;height:${th}px"></div>
      <div class="ds-title" style="left:${cx}px;top:${cy - 58}px">
        <div class="ds-title-main">${firstRound ? 'Todos à mesa!' : `Rodada ${data.round}`}</div>
        <div class="ds-title-sub">${esc(state.theme?.name || '')}</div>
      </div>
      <div class="ds-deck" style="left:${cx}px;top:${cy}px"></div>
      <button class="ds-skip">Pular ›</button>`;
    document.body.appendChild(el);
    this.el = el;
    el.querySelector('.ds-skip').onclick = () => this.finish(true);

    // Cadeiras em volta da elipse (θ = 90° é embaixo)
    const pos = (k, f) => {
      const a = Math.PI / 2 + k * 2 * Math.PI / n;
      return { x: cx + (rx * f) * Math.cos(a), y: cy + (ry * f) * Math.sin(a), a };
    };
    const clampX = x => Math.max(area.left + 38, Math.min(area.right - 38, x));
    const seatEls = seats.map((p, k) => {
      const s = pos(k, 1);
      const off = 34; // cadeira um pouco para fora da borda
      const sx = clampX(s.x + off * Math.cos(s.a)), sy = Math.min(area.bottom - 34, s.y + off * Math.sin(s.a));
      const seat = document.createElement('div');
      seat.className = `ds-seat${p === me ? ' me' : ''}`;
      seat.style.left = sx + 'px'; seat.style.top = sy + 'px';
      seat.innerHTML = `
        <span class="av" style="--pc:${playerColor(p)}">${esc(initial(p))}</span>
        <span class="ds-name">${p === me ? 'Você' : esc(playerLabel(p))}</span>
        <span class="ds-chips">${scores['p' + p] || 0} pts</span>
        ${p === 1 ? '<span class="ds-dealer" title="Dealer (host)">D</span>' : ''}`;
      el.appendChild(seat);
      return seat;
    });

    // ── 1) Jogadores sentando
    let t = 150;
    seatEls.forEach((s, i) => this.at(firstRound ? t + i * DEAL.seatPop : t, () => s.classList.add('in')));
    t += firstRound ? n * DEAL.seatPop + 350 : 450;

    // ── 2) Distribuição: começa à esquerda do dealer (host) e termina nele
    const hostK = Math.max(0, seats.indexOf(1));
    const order = Array.from({ length:n }, (_, j) => (hostK + 1 + j) % n);
    const deck = el.querySelector('.ds-deck');
    this.at(t - 150, () => el.querySelector('.ds-title').classList.add('out')); // o título sai para as cartas passarem
    let myCard = null;
    order.forEach((k, j) => this.at(t + j * DEAL.dealGap, () => {
      const land = pos(k, .64);
      const card = document.createElement('div');
      card.className = 'ds-card';
      card.style.left = cx + 'px'; card.style.top = cy + 'px';
      el.appendChild(card);
      const rot = (Math.random() * 24 - 12) + (land.a * 180 / Math.PI - 90);
      card.animate([
        { transform:'translate(-50%,-50%) rotate(0deg) scale(.9)' },
        { transform:`translate(calc(-50% + ${land.x - cx}px), calc(-50% + ${land.y - cy}px)) rotate(${rot + 360}deg) scale(1)` }
      ], { duration:DEAL.flight, easing:'cubic-bezier(.2,.75,.25,1)', fill:'forwards' });
      FX.replay(deck, 'ds-deal');
      this.at(DEAL.flight, () => FX.replay(seatEls[k], 'fx-pop'));
      if (k === 0) myCard = { card, x:land.x, y:land.y, rot };
    }));
    t += n * DEAL.dealGap + DEAL.flight + 150;

    // ── 3) A sua carta brilha
    this.at(t, () => {
      if (!myCard) return;
      myCard.card.classList.add('mine');
      const lbl = document.createElement('div');
      lbl.className = 'ds-mine-label';
      lbl.style.left = myCard.x + 'px'; lbl.style.top = (myCard.y - 46) + 'px';
      lbl.textContent = 'sua carta';
      el.appendChild(lbl);
    });
    t += DEAL.showMine;

    // ── 4) A sua carta desliza até a tela da carta e a mesa some
    this.at(t, () => this.handoff(myCard));
    return true;
  },

  handoff(myCard) {
    const target = document.getElementById('card-flip-wrap');
    if (!this.el || !myCard || !target) return this.finish();
    this.el.classList.add('leaving');
    const r = target.getBoundingClientRect();
    const c = myCard.card;
    const from = c.getBoundingClientRect();
    c.getAnimations().forEach(a => a.cancel());
    // A partir daqui o voo é por posição/tamanho absolutos (a carta cresce até o tamanho real)
    Object.assign(c.style, { left:from.left + 'px', top:from.top + 'px', width:from.width + 'px', height:from.height + 'px', transform:'none' });
    c.animate([
      { left:from.left + 'px', top:from.top + 'px', width:from.width + 'px', height:from.height + 'px', transform:`rotate(${myCard.rot % 360}deg)`, borderRadius:'5px' },
      { left:r.left + 'px', top:r.top + 'px', width:r.width + 'px', height:r.height + 'px', transform:'rotate(0deg)', borderRadius:'18px' }
    ], { duration:DEAL.handoff, easing:'cubic-bezier(.3,.7,.2,1)', fill:'forwards' }).onfinish = () => this.finish();
  },

  // Encerra a cena e mostra a carta de verdade
  finish(skipped) {
    this.stop();
    const real = document.getElementById('card-flip-wrap');
    if (skipped && real) FX.replay(real, 'deal-in');
  },

  stop() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    if (this.el) { this.el.remove(); this.el = null; }
    const real = document.getElementById('card-flip-wrap');
    if (real) real.style.visibility = '';
    this.running = false;
  },

  at(ms, fn) {
    this.timers.push(setTimeout(fn, ms));
  }
};
