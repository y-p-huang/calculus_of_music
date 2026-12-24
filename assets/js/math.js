/* Typesets the $...$ and $$...$$ formulas on every page. */
document.addEventListener('DOMContentLoaded', () => {
  if (!window.renderMathInElement) return;
  window.renderMathInElement(document.body, {
    delimiters: [
      { left: '$$', right: '$$', display: true },
      { left: '$', right: '$', display: false },
    ],
    throwOnError: false,
  });
});
