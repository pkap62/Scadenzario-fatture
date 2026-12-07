/**
 * Restituisce la data in formato GG/MM/AAAA usando il fuso orario LOCALE
 * (a differenza di toISOString(), che usa UTC e vicino alla mezzanotte
 * può restituire il giorno precedente o successivo).
 */
export function formatLocalItalianDate(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

/** true se la stringa è una data valida in formato GG/MM/AAAA (es. 31/02/2026 non è valida). */
export function isValidItalianDate(value: string): boolean {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((value || '').trim());
  if (!m) return false;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}
