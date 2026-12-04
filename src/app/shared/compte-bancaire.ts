import { ENTREPRISE } from '../config/entreprise.config';

/** Compte de la boutique qui reçoit les virements et versements, et où envoyer le reçu. */
export const COMPTE_BANCAIRE = {
  banque: 'BH Bank',
  titulaire: 'BEN CHIDA KAMEL',
  rib: '14029029100703038220',
  /** Le même RIB, groupé (banque · agence · compte · clé) pour être recopié sans erreur. */
  ribAffiche: '14 029 0291007030382 20',
  email: ENTREPRISE.email,
  telephone: ENTREPRISE.telephone
};
