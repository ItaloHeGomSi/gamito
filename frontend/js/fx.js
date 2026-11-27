// ══════════════════════════════════
// ANIMAÇÕES — utilitários reaproveitados pelas telas.
// Podem ser desligadas pelo botão "Animações" do painel de jogadores (fica salvo no navegador).
// ══════════════════════════════════
const FX = {
  reduced() {
    try { return localStorage.getItem('ito-anim') === 'off'; } catch (e) { return false; }
  },
  setEnabled(on) {
    try { localStorage.setItem('ito-anim', on ? 'on' : 'off'); } catch (e) {}
    this.applySetting();
  },
  applySetting() {
    const off = this.reduced();
    document.documentElement.classList.toggle('no-anim', off);
    const btn = document.getElementById('anim-toggle');
    if (btn) btn.textContent = off ? '✨ Animações: desligadas' : '✨ Animações: ligadas';
  },

  // Re-renderiza uma lista e anima cada item (data-key) da posição antiga até a nova
  flip(container, render) {
    const before = new Map([...container.children].map(el => [el.dataset.key, el.getBoundingClientRect().top]));
    render();
    if (this.reduced()) return;
    [...container.children].forEach(el => {
      const top = before.get(el.dataset.key);
      if (top === undefined) return;
      const dy = top - el.getBoundingClientRect().top;
      if (Math.abs(dy) < 1) return;
      el.animate([{ transform:`translateY(${dy}px)` }, { transform:'none' }],
                 { duration:450, easing:'cubic-bezier(.2,.8,.2,1)' });
    });
  },

  // Conta de "from" até "to" dentro do elemento
  countUp(el, from, to, { duration = 700, delay = 0, prefix = '' } = {}) {
    if (!el) return;
    if (this.reduced() || from === to) { el.textContent = prefix + to; return; }
    el.textContent = prefix + from;
    const start = performance.now() + delay;
    const step = now => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = prefix + Math.round(from + (to - from) * eased);
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },

  // Reinicia uma animação CSS (classe) no elemento
  replay(el, cls) {
    if (!el || this.reduced()) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    el.addEventListener('animationend', () => el.classList.remove(cls), { once:true });
  },

  // "+2" que sobe e some em cima do elemento
  floatText(el, text) {
    if (!el || this.reduced()) return;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const f = document.createElement('div');
    f.className = 'fx-float';
    f.textContent = text;
    f.style.left = (r.left + r.width / 2) + 'px';
    f.style.top = r.top + 'px';
    document.body.appendChild(f);
    f.addEventListener('animationend', () => f.remove());
  },

  // Uma cartinha voa de um elemento até outro (ex.: dica enviada → seu lugar no painel)
  flyCard(fromEl, toEl) {
    if (!fromEl || !toEl || this.reduced()) return;
    const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
    if (!a.width || !b.width) return;
    const c = document.createElement('div');
    c.className = 'fx-flycard';
    document.body.appendChild(c);
    const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2;
    const x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
    c.animate([
      { transform:`translate(${x0}px,${y0}px) rotate(0) scale(1)`, opacity:1 },
      { transform:`translate(${(x0 + x1) / 2}px,${Math.min(y0, y1) - 60}px) rotate(200deg) scale(.9)`, opacity:1, offset:.5 },
      { transform:`translate(${x1}px,${y1}px) rotate(360deg) scale(.35)`, opacity:.2 }
    ], { duration:750, easing:'cubic-bezier(.4,0,.2,1)' }).onfinish = () => {
      c.remove();
      this.replay(toEl, 'fx-pop');
    };
  },

  // Chuva de cartinhas na vitória
  confetti(count = 40) {
    if (this.reduced()) return;
    const colors = ['#fbf7ec', '#7a1f24', '#c9a25a', '#9b2c2c'];
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'fx-confetti';
      p.style.left = Math.random() * 100 + 'vw';
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 1.2) + 's';
      p.style.animationDuration = (2.4 + Math.random() * 1.6) + 's';
      p.style.setProperty('--spin', (Math.random() * 720 - 360) + 'deg');
      p.style.setProperty('--drift', (Math.random() * 30 - 15) + 'vw');
      document.body.appendChild(p);
      p.addEventListener('animationend', () => p.remove());
    }
  },

  // Entrada escalonada dos filhos de uma lista (só na primeira vez que a tela abre)
  stagger(container) {
    if (!container || this.reduced()) return;
    [...container.children].forEach((el, i) => {
      el.animate([{ opacity:0, transform:'translateY(14px)' }, { opacity:1, transform:'none' }],
                 { duration:380, delay:i * 70, easing:'ease-out', fill:'backwards' });
    });
  }
};
