/**
 * Impostazioni dell'organizzazione che usa l'app.
 *
 * OWN_ORGANIZATION_NAME:
 *  - è il destinatario predefinito quando nell'XML manca il CessionarioCommittente;
 *  - le fatture EMESSE da questa organizzazione (cioè in cui compare come fornitore /
 *    CedentePrestatore) vengono registrate come ENTRATE.
 * Il confronto avviene sul nome completo (maiuscole, punteggiatura e spazi ignorati),
 * così le fatture di altri fornitori che contengono solo "Parrocchia" non vengono più
 * scambiate per entrate.
 */
export const OWN_ORGANIZATION_NAME = 'Parrocchia Sacro Cuore al Romito';

function normalizeName(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** true se il nome indicato corrisponde all'organizzazione che usa l'app. */
export function isOwnOrganization(name: string): boolean {
  const target = normalizeName(OWN_ORGANIZATION_NAME);
  const candidate = normalizeName(name);
  return Boolean(candidate) && (candidate === target || candidate.includes(target));
}
