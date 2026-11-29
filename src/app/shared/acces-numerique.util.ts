/** Durée d'accès d'une version numérique : dernier jour de lecture « AAAA-MM-JJ », vide =
 *  illimité. Le serveur reste seul juge (backend utils/accesNumerique.js) : ceci n'est
 *  qu'un affichage. */

/** La date est dépassée (jour de Tunisie) : la version numérique n'est plus vendue. */
export function accesTermine(jusquau: string | undefined | null): boolean {
  return !!jusquau && new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Tunis' }) > jusquau;
}

/** La version numérique se vend si un fichier est lié en caisse et que l'accès n'est pas clos. */
export function numeriqueDisponible(a: { versionNumerique?: boolean; accesJusquau?: string } | null | undefined): boolean {
  return !!a?.versionNumerique && !accesTermine(a.accesJusquau);
}

/** Prix de la version numérique : celui saisi en caisse, sinon le prix du papier. */
export function prixVersionNumerique(a: { prix: number; prixNumerique?: number }): number {
  return a.prixNumerique || a.prix;
}

/** « 2027-06-30 » → « 30/06/2027 ». */
export function dateAcces(jusquau: string | undefined | null): string {
  return (jusquau || '').split('-').reverse().join('/');
}
