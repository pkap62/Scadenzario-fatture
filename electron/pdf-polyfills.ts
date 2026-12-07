/**
 * Polyfill minimi per pdf.js (usato da pdf-parse) nel processo principale di Electron.
 * Servono solo a caricare la libreria: per estrarre il TESTO dei PDF non si disegna
 * nulla, quindi non serve il modulo nativo @napi-rs/canvas (che andrebbe compilato
 * separatamente per ogni architettura Mac).
 * Deve essere importato PRIMA di qualsiasi modulo che carica pdf-parse.
 */
const g = globalThis as any;
for (const name of ['DOMMatrix', 'ImageData', 'Path2D']) {
  if (typeof g[name] === 'undefined') g[name] = class {};
}
export {};
