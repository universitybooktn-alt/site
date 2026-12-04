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
  /** À confirmer sur les documents officiels, puis passer `formeJuridiqueConfirmee` à `true`. */
  formeJuridique: 'SARL' as string | null,
  formeJuridiqueConfirmee: false,
  adresseSiege: null as string | null,
  /** Adresse du retrait en magasin et des retours. */
  adresseRetrait: null as string | null,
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
  hebergeur: { nom: 'Vercel Inc.', site: 'https://vercel.com', regionServeur: 'région « iad1 » (Washington, États-Unis)' },
  baseDeDonnees: {
    fournisseur: 'MongoDB Atlas',
    region: 'AWS « us-east-1 » (États-Unis)',
    /** Déduite de la configuration locale : à vérifier dans le tableau de bord Atlas. */
    regionConfirmee: false
  },
  transporteur: 'Best Delivery',
  /** Référence de la déclaration (et de l'autorisation de transfert à l'étranger) auprès de
   *  l'INPDP — loi organique n° 2004-63, articles 7 et 52. */
  referenceInpdp: null as string | null
};

/** Forfait de livraison à domicile (TND). Même valeur que le serveur
 *  (backend/services/facture.service.js#FRAIS_LIVRAISON_DOMICILE_DT). */
export const FRAIS_LIVRAISON_DOMICILE = 9;

/**
 * Conditions commerciales et durées de conservation décidées par le propriétaire (décembre 2026),
 * à faire relire par un juriste. Pour une proposition non encore validée, passer `validees` à
 * `false` : un bandeau « À VALIDER » apparaît sur les pages.
 */
export const POLITIQUE = {
  validees: true,
  delaiLivraisonJoursOuvrables: { min: 2, max: 5 },
  /** Rétractation après réception : minimum légal (loi 2000-83, article 30). */
  delaiRetourJoursOuvrables: 10,
  /** Demande de retour ou d'échange de convenance après réception. */
  delaiEchangeJoursOuvrables: 10,
  /** Remboursement initié après validation de l'annulation ou du retour. */
  delaiRemboursementJoursOuvrables: 7,
  /** Plafond légal à compter du retour des marchandises (articles 30 et 31). */
  delaiLegalRemboursementJoursOuvrables: 10,
  delaiPremiereReponseJoursOuvrables: 2,
  objectifTraitementJoursOuvrables: 7,
  ageMinimal: 18,
  paniersAbandonnesJours: 30,
  /** Mettre à `true` quand la suppression automatique est activée sur le serveur
   *  (PURGE_RETENTION_ACTIVE=true), après validation juridique. */
  suppressionAutomatiqueActive: false
};

export const DELAI_LIVRAISON =
  `${POLITIQUE.delaiLivraisonJoursOuvrables.min} à ${POLITIQUE.delaiLivraisonJoursOuvrables.max} jours ouvrables`;

export const DUREES_CONSERVATION = [
  { donnees: 'Comptes actifs', duree: 'Pendant la durée d’utilisation du compte' },
  { donnees: 'Comptes inactifs', duree: `3 ans après la dernière activité, puis anonymisation (sauf obligation, litige ou accès à un document numérique encore ouvert)` },
  { donnees: 'Commandes, factures et justificatifs comptables', duree: 'Selon les obligations légales, fiscales et comptables tunisiennes' },
  { donnees: 'Réclamations et demandes d’assistance', duree: '1 an après leur clôture, sauf litige ou obligation légale' },
  { donnees: 'Journaux techniques', duree: '6 mois' },
  { donnees: 'Paniers abandonnés', duree: `${POLITIQUE.paniersAbandonnesJours} jours (enregistrés dans votre navigateur)` },
  { donnees: 'Avis clients', duree: 'Pendant leur publication ; données personnelles supprimées ou anonymisées lorsque cela s’applique' },
  { donnees: 'Reçus de virement bancaire', duree: 'Jusqu’à l’expiration de la durée de conservation légalement nécessaire, puis suppression' },
  { donnees: 'Données bancaires sensibles (carte)', duree: 'Aucune conservation directe par University Book : elles sont saisies sur la page de paiement de Flouci' }
];

/** Version des CGV acceptée au paiement. À changer avec le texte des CGV, ET dans
 *  backend/config/cgv.js : le serveur refuse une autre version. */
export const CGV_VERSION = '2026-12-04.3';
export const CGV_DATE = '4 décembre 2026';
export const CONFIDENTIALITE_DATE = '4 décembre 2026';
