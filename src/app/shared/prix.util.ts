/** Format unique des prix affichés : trois décimales (millimes) suivies de « TND ».
 *  Les montants enregistrés et envoyés aux API ne sont pas concernés. */
export function formaterPrix(valeur: number | string | null | undefined): string {
  const n = Number(valeur);
  const sur = Number.isFinite(n) ? n : 0;
  // « -0.000 » n'a pas de sens pour un montant.
  return `${(Math.abs(sur) < 0.0005 ? 0 : sur).toFixed(3)} TND`;
}

/** Libellés enregistrés avant le passage à « TND » (ex. « … = 1.000 DT ») : corrigés à
 *  l'affichage seulement, la base n'est pas modifiée. */
export function libelleEnTnd(texte: string | null | undefined): string {
  return (texte || '').replace(/(\d)\s?DT\b/g, '$1 TND');
}
