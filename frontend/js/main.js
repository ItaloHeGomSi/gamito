// ══════════════════════════════════
// INICIALIZAÇÃO DA PÁGINA
// ══════════════════════════════════
window.addEventListener('DOMContentLoaded', () => {
  FX.applySetting(); // animações ligadas/desligadas, conforme a escolha salva
  const p = document.getElementById('card-back-pattern');
  if (p) p.innerHTML = Array(25).fill('<span></span>').join('');
});
