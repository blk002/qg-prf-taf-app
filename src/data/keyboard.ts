/** Quando o teclado abre e a tela encolhe, traz o campo em uso para a parte visível. */
export function keepFocusedFieldVisible(): void {
  const viewport = window.visualViewport;
  if (!viewport) return;
  let lastHeight = viewport.height;
  viewport.addEventListener('resize', () => {
    const shrank = viewport.height < lastHeight;
    lastHeight = viewport.height;
    const field = document.activeElement;
    if (!shrank || !(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
    requestAnimationFrame(() => field.scrollIntoView({ block: 'center' }));
  });
}
