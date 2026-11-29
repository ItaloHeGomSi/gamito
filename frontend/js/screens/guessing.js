// ══════════════════════════════════
// PALPITES — todos adivinham ao mesmo tempo, em 2 páginas:
//   1) quem escreveu cada dica (+ voto na melhor dica)   2) a ordem dos números
// ══════════════════════════════════
async function startGuessing() {
  if (!state.isHost) return;
  const d = await Rooms.get(state.gameCode);
  if (!d || d.status !== 'playing') return;
  const hints = d.hints || {};
  const rp = state.roundPlayers;
  const missing = rp.filter(p => !hints[p]).length;
  if (missing && !confirm(`${missing} jogador(es) ainda não enviaram a dica. Avançar mesmo assim?`)) return;
  await Rooms.startGuessing(state.gameCode, buildCards(rp, hints));
}

function enterGuessing(data) {
  clearHintTimer();
  state.cards = toArr(data.cards);
  state.guessOrder = state.cards.map((_, i) => i);
  state.guessAuthors = {};
  // Com 2 jogadores só existe uma dica dos outros: o autor já vem marcado (e não vale ponto)
  const others = state.roundPlayers.filter(p => p !== state.myPlayerNum);
  if (others.length === 1) state.cards.forEach((c, ci) => { if (c.p !== state.myPlayerNum && c.h) state.guessAuthors[ci] = others[0]; });
  state.guessVote = null;
  state.guessSent = false;
  state.guessDirty = false;
  const t = state.theme || {};
  document.querySelectorAll('[data-theme-name]').forEach(el => el.textContent = t.name || '—');
  document.querySelectorAll('[data-theme-min]').forEach(el => el.textContent = t.min || '—');
  document.querySelectorAll('[data-theme-max]').forEach(el => el.textContent = t.max || '—');
  document.querySelectorAll('[data-host-only]').forEach(el => el.style.display = state.isHost ? 'block' : 'none');
  renderAuthorCards();
  renderGuessCards();
  updateSubmitBtn();
  showScreen('screen-guess-authors');
  FX.stagger(document.getElementById('author-cards'));
}

function hintHtml(c) {
  return `<div class="gc-hint${c.h?'':' empty'}">${c.h ? esc(c.h) : '(não enviou dica)'}</div>`;
}
function canVote() {
  return state.cards.some(c => c.p !== state.myPlayerNum && c.h);
}
function guessProblem() {
  const missing = authorsMissing();
  if (missing.length) return `Falta marcar quem escreveu: ${missing.map(i => LETTERS[i]).join(', ')}`;
  if (canVote() && state.guessVote === null) return 'Vote na ⭐ melhor dica antes de continuar';
  return null;
}
function setVote(ci) {
  state.guessVote = state.guessVote === ci ? null : ci;
  markGuessEdited();
  renderAuthorCards();
}
function authorsMissing() {
  const me = state.myPlayerNum;
  return state.cards.map((_, i) => i).filter(i => state.cards[i].p !== me && state.cards[i].h && !state.guessAuthors[i]);
}

// ── Página 1: quem escreveu
function renderAuthorCards() {
  const list = document.getElementById('author-cards');
  const me = state.myPlayerNum;
  const others = state.roundPlayers.filter(p => p !== me);
  list.innerHTML = '';
  state.cards.forEach((c, ci) => {
    const mine = c.p === me, sel = state.guessAuthors[ci];
    let bottom;
    if (mine) bottom = '<span class="gc-mine">✍️ Esta é a sua dica</span>';
    else if (!c.h) bottom = '<span class="gc-note">Sem dica — não vale ponto</span>';
    else if (others.length === 1) bottom = `<span class="gc-note">Só pode ser <strong>${esc(playerLabel(others[0]))}</strong> — com 2 jogadores o autor não vale ponto</span>`;
    else bottom = `<select class="gc-author${sel?' filled':''}">
        <option value="">Quem escreveu?</option>
        ${others.map(p => `<option value="${p}"${sel===p?' selected':''}>${esc(playerLabel(p))}</option>`).join('')}
      </select>`;
    const voted = state.guessVote === ci;
    const voteBtn = (!mine && c.h) ? `<button class="vote-btn${voted?' on':''}">${voted ? '⭐ Seu voto' : '☆ Melhor dica'}</button>` : '';
    const el = document.createElement('div');
    el.className = `ord-card guess-card${mine?' is-me':''}${voted?' voted':''}`;
    el.innerHTML = `<div class="gc-top"><div class="gc-letter">${LETTERS[ci]}</div>${hintHtml(c)}</div>
                    <div class="gc-bottom">${bottom}${voteBtn}</div>`;
    const s = el.querySelector('select');
    if (s) s.onchange = () => setAuthor(ci, s.value ? Number(s.value) : null);
    const vb = el.querySelector('.vote-btn');
    if (vb) vb.onclick = () => setVote(ci);
    list.appendChild(el);
  });
  Table.markGuesses(); // o seu chute aparece também nas dicas da mesa
}

function setAuthor(ci, p) {
  // Cada jogador só pode ser autor de uma carta: se já estava em outra, sai de lá
  if (p) Object.keys(state.guessAuthors).forEach(k => { if (state.guessAuthors[k] === p && Number(k) !== ci) delete state.guessAuthors[k]; });
  if (p) state.guessAuthors[ci] = p; else delete state.guessAuthors[ci];
  markGuessEdited();
  renderAuthorCards();
}

function goToOrderStep() {
  const problem = guessProblem();
  if (problem) { toast(problem); return; }
  renderGuessCards();
  showScreen('screen-ordering');
  FX.stagger(document.getElementById('cards-list'));
}
function backToAuthors() {
  renderAuthorCards();
  showScreen('screen-guess-authors');
}

// ── Página 2: ordem dos números
let dragIdx = null;
function renderGuessCards() {
  const list = document.getElementById('cards-list');
  list.innerHTML = '';
  const me = state.myPlayerNum;
  const n = state.guessOrder.length;

  state.guessOrder.forEach((ci, pos) => {
    const c = state.cards[ci];
    const mine = c.p === me, chosen = state.guessAuthors[ci];
    const who = mine ? '<span class="gc-mine">✍️ Sua dica</span>'
              : chosen ? `<span class="gc-note">Seu chute: <strong>${esc(playerLabel(chosen))}</strong></span>`
              : '<span class="gc-note"></span>';
    const voted = state.guessVote === ci;
    const el = document.createElement('div');
    el.className = `ord-card guess-card${mine?' is-me':''}${voted?' voted':''}`;
    el.dataset.key = ci;
    el.innerHTML = `
      <div class="gc-top">
        <div class="ord-pos">${pos+1}º</div>
        <div class="gc-letter">${LETTERS[ci]}</div>
        ${hintHtml(c)}
        <div class="ord-handle" title="Arrastar">⠿</div>
        <div class="gc-move">
          <button data-mv="-1" aria-label="Subir" ${pos===0?'disabled':''}>▲</button>
          <button data-mv="1" aria-label="Descer" ${pos===n-1?'disabled':''}>▼</button>
        </div>
      </div>
      <div class="gc-bottom">
        ${who}
        ${voted ? '<span class="chip gold">⭐ Seu voto</span>' : ''}
        ${pos===0 ? '<span class="ord-indicator top">MAIOR</span>' : ''}
        ${pos===n-1 ? '<span class="ord-indicator bottom">MENOR</span>' : ''}
      </div>`;

    el.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => moveGuess(pos, pos + Number(b.dataset.mv)));
    // Arrastar só pela alça (desktop); no celular usa as setas
    el.querySelector('.ord-handle').onmousedown = () => { el.draggable = true; };
    el.addEventListener('dragstart', e => { dragIdx = pos; e.dataTransfer.effectAllowed = 'move'; setTimeout(() => el.classList.add('dragging'), 0); });
    el.addEventListener('dragend', () => { el.draggable = false; el.classList.remove('dragging'); document.querySelectorAll('.guess-card').forEach(x => x.classList.remove('drag-over')); dragIdx = null; });
    el.addEventListener('dragover', e => { if (dragIdx === null) return; e.preventDefault(); document.querySelectorAll('.guess-card').forEach(x => x.classList.remove('drag-over')); el.classList.add('drag-over'); });
    el.addEventListener('drop', e => { e.preventDefault(); if (dragIdx !== null && dragIdx !== pos) moveGuess(dragIdx, pos); });
    list.appendChild(el);
  });
}

function moveGuess(from, to) {
  if (to < 0 || to >= state.guessOrder.length) return;
  const [m] = state.guessOrder.splice(from, 1);
  state.guessOrder.splice(to, 0, m);
  markGuessEdited();
  FX.flip(document.getElementById('cards-list'), renderGuessCards); // a carta desliza até a nova posição
}

function markGuessEdited() {
  if (state.guessSent) state.guessDirty = true;
  updateSubmitBtn();
}

function updateSubmitBtn() {
  const btn = document.getElementById('submit-guess-btn');
  if (!state.guessSent) { btn.disabled = false; btn.textContent = 'Enviar palpite ✓'; }
  else if (state.guessDirty) { btn.disabled = false; btn.textContent = 'Reenviar palpite ✓'; }
  else { btn.disabled = true; btn.textContent = '✓ Palpite enviado (pode mudar até o host revelar)'; }
}

async function submitGuess() {
  const problem = guessProblem();
  if (problem) { toast(problem); backToAuthors(); return; }
  const authors = {};
  Object.keys(state.guessAuthors).forEach(k => authors['c' + k] = state.guessAuthors[k]);
  await Rooms.sendGuess(state.gameCode, state.myPlayerNum, { order: state.guessOrder, authors, vote: state.guessVote });
  state.guessSent = true;
  state.guessDirty = false;
  updateSubmitBtn();
  FX.flyCard(document.getElementById('submit-guess-btn'), playerAnchor(state.myPlayerNum));
  toast('Palpite enviado!');
}

function renderGuessProgress(data) {
  const g = data.guesses || {};
  const rp = state.roundPlayers;
  const sent = rp.filter(p => g[p]).length;
  const chips = rp.map(p => `<span class="chip ${g[p]?'ok':''}">${g[p]?'✓ ':''}${esc(playerLabel(p))}</span>`).join('');
  document.querySelectorAll('[data-guess-label]').forEach(el => el.textContent = `Palpites enviados: ${sent}/${rp.length}`);
  document.querySelectorAll('[data-guess-chips]').forEach(el => el.innerHTML = chips);
  document.querySelectorAll('[data-reveal-btn]').forEach(b =>
    b.textContent = sent === rp.length ? 'Todos enviaram → Revelar resultado' : `Revelar resultado (${sent}/${rp.length}) →`);
}
