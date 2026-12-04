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
  nomCommercial: 'University Book',
  /** Dénomination légale exacte (patente, extrait RNE). */
  denominationLegale: null as string | null,
  formeJuridique: null as string | null,
  adresseSiege: null as string | null,
  matriculeFiscal: '1488077K',
  /** Identifiant au Registre National des Entreprises, s'il diffère du matricule fiscal. */
  numeroRne: null as string | null,
  responsablePublication: 'Kamel Ben Chida',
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

/**
 * Conditions commerciales et durées de conservation, validées par le propriétaire le
 * 4 décembre 2026 (relecture juridique recommandée). Pour une nouvelle proposition non encore
 * validée, repasser `validees` à `false` : un bandeau « À VALIDER » apparaît sur les pages.
 */
export const POLITIQUE = {
  validees: true,
  delaiLivraisonJoursOuvrables: { min: 2, max: 5 },
  /** Rétractation après réception : minimum légal (loi 2000-83, article 30). */
  delaiRetourJoursOuvrables: 10,
  /** Remboursement après validation du retour. */
  delaiRemboursementJoursOuvrables: 7,
  /** Plafond légal à compter du retour des marchandises (articles 30 et 31). */
  delaiLegalRemboursementJoursOuvrables: 10
};

export const DELAI_LIVRAISON =
  `${POLITIQUE.delaiLivraisonJoursOuvrables.min} à ${POLITIQUE.delaiLivraisonJoursOuvrables.max} jours ouvrables`;

export const DUREES_CONSERVATION = [
  { donnees: 'Comptes actifs', duree: 'Pendant la durée d’utilisation du compte' },
  { donnees: 'Comptes inactifs', duree: '3 ans après la dernière activité' },
  { donnees: 'Commandes et factures', duree: 'Conformément aux obligations légales, fiscales et comptables tunisiennes' },
  { donnees: 'Demandes au service client', duree: '1 an après leur clôture' },
  { donnees: 'Journaux techniques', duree: '6 mois' },
  { donnees: 'Données bancaires sensibles (carte)', duree: 'Aucune conservation directe par University Book : elles sont saisies sur la page de paiement de Flouci' }
];

/** Version des CGV acceptée au paiement. À changer avec le texte des CGV, ET dans
 *  backend/config/cgv.js : le serveur refuse une autre version. */
export const CGV_VERSION = '2026-12-04.2';
export const CGV_DATE = '4 décembre 2026';
export const CONFIDENTIALITE_DATE = '4 décembre 2026';
