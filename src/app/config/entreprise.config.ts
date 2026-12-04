/**
 * Informations de l'entreprise : source unique du site (pied de page, contact, pages légales,
 * factures imprimées). Le backend a son équivalent : backend/config/entreprise.js.
 *
 * ⚠️ AVANT LA MISE EN PRODUCTION : renseigner les valeurs `null` ci-dessous. Elles s'affichent
 * en « [À COMPLÉTER : …] » sur les pages légales et restent masquées ailleurs. Aucune ne doit
 * être inventée : reprendre les documents officiels (patente, extrait RNE).
 */
export const ENTREPRISE = {
  nomSite: 'University Book',
  /** Nom commercial / dénomination légale exacte. */
  nomCommercial: null as string | null,
  formeJuridique: null as string | null,
  adresseSiege: null as string | null,
  matriculeFiscal: '1488077K',
  /** Identifiant au Registre National des Entreprises, s'il diffère du matricule fiscal. */
  numeroRne: null as string | null,
  /** Personne responsable de la publication / représentant légal. */
  responsablePublication: null as string | null,
  email: 'universitybooktn@gmail.com',
  telephone: '+216 25 772 278',
  telephoneLien: 'tel:+21625772278',
  pays: 'Tunisie',
  devise: 'TND',
  prestatairePaiement: 'Flouci',
  siteWeb: 'https://www.university-book.tn',
  hebergeur: { nom: 'Vercel Inc.', site: 'https://vercel.com' },
  transporteur: 'Best Delivery',
  /** Référence de la déclaration (et de l'autorisation de transfert à l'étranger) auprès de
   *  l'INPDP — loi organique n° 2004-63, articles 7 et 52. */
  referenceInpdp: null as string | null
};

/** Forfait de livraison à domicile (TND). Même valeur que le serveur
 *  (backend/services/facture.service.js#FRAIS_LIVRAISON_DOMICILE_DT). */
export const FRAIS_LIVRAISON_DOMICILE = 9;

/** Version des CGV acceptée au paiement. À changer avec le texte des CGV, ET dans
 *  backend/config/cgv.js : le serveur refuse une autre version. */
export const CGV_VERSION = '2026-12-04';
export const CGV_DATE = '4 décembre 2026';
export const CONFIDENTIALITE_DATE = '4 décembre 2026';
