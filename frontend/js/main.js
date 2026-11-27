// ══════════════════════════════════
// INICIALIZAÇÃO DA PÁGINA
// ══════════════════════════════════
window.addEventListener('DOMContentLoaded', () => {
  const p = document.getElementById('card-back-pattern');
  if (p) p.innerHTML = Array(25).fill('<span></span>').join('');
});
