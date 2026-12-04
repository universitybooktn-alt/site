import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { formaterPrix } from '../shared/prix.util';

export type Domaine = 'documents' | 'fournitures';

export interface VarianteCouleur {
  nom: string;
  hex: string;
  stock: number;
}

export interface VarianteFormat {
  nom: string;
  prixDelta: number;
  stock: number;
}

export interface Produit {
  id: number;
  /** _id Mongo réel (Produit ou DocumentCatalogue) — `id` ci-dessus est un hash numérique pour
   *  les routes/trackBy front. Utilisé pour l'édition admin directe depuis la Boutique. */
  mongoId: string;
  titre: string;
  domaine: Domaine;
  categorie: string;
  sousCategorie?: string;
  sousSousCategorie?: string;
  prix: number;
  gratuit: boolean;
  type: string;
  sku: string;
  icone: string;
  iconeBg: string;
  badge?: string;
  nouveaute?: boolean;
  populaire?: boolean;
  ancienPrix?: number;
  /** Remise (%) réservée aux porteurs de la carte fidélité (client connecté) — 0/absent sinon. */
  remiseCarteFidelite?: number;
  disponible?: boolean;
  /** Vente par pack (synchronisée depuis la fiche produit caisse). `packPrix` et `packNbPieces`
   *  ne sont définis QUE si les deux sont renseignés (> 0) — la Boutique propose alors le choix
   *  pièce / pack. */
  packNbPieces?: number;
  packPrix?: number;
  /** Note moyenne (sur 5) et nombre d'avis, à titre indicatif — démonstration. */
  note?: number;
  nombreAvis?: number;
  /** Vrai uniquement pour un document publié depuis la page caisse « Fournisseurs » (Documents
   *  numériques) — voir backend/controllers/syncDocumentSite.js. Sert à restreindre les vues
   *  « Documents Payants » / « Documents Gratuits » du Header à ces seuls documents. */
  origineCaisse?: boolean;
  /** Un fichier est lié au produit en caisse : version numérique lisible en ligne disponible. */
  versionNumerique?: boolean;
  /** Prix de la version numérique saisi en caisse — absent = même prix que le papier. */
  prixNumerique?: number;
  /** Dernier jour d'accès à la version numérique (« AAAA-MM-JJ ») — vide = illimité. */
  accesJusquau?: string;

  /* ── Communs ── */
  marque?: string;
  codeBarres?: string;
  stock?: number;
  images?: string[];
  description?: string;

  /* ── Spécifique Documents ── */
  auteur?: string;
  editeur?: string;
  annee?: number;
  faculte?: string;
  filiere?: string;
  semestre?: string;
  matiereEnseignee?: string;
  nombrePages?: number;
  langue?: string;
  formatDocument?: 'Papier' | 'PDF';
  apercuDisponible?: boolean;

  /* ── Spécifique Fournitures scolaires ── */
  couleurs?: VarianteCouleur[];
  formats?: VarianteFormat[];
  dimensions?: string;
  poids?: string;
  matiereComposition?: string;
  garantie?: string;
  compatibleAvec?: string;
  contenuPack?: string;
  uniteVente?: 'Pièce' | 'Pack';
  /** Composition d'un pack multi-produits (admin, badge "Pack") : un item par produit inclus,
   *  avec son image (chemin brut — appliquer photoUrl() à l'affichage, comme `images`).
   *  Absent/vide pour tout produit qui n'est pas un pack de ce type. */
  packItems?: PackItemVue[];
}

export interface PackItemVue {
  titre: string;
  quantite: number;
  /** Image du produit inclus (chemin brut renvoyé par l'API — /uploads/... ou URL R2 absolue). */
  image?: string;
}

/** Forme brute renvoyée par GET /api/catalogue/produits — voir backend/controllers/catalogue.controller.js. */
interface ProduitApi {
  _id: string;
  titre: string;
  description?: string;
  categorie?: string;
  sousCategorie?: string;
  sousSousCategorie?: string;
  type?: string;
  prix: number;
  stock?: number;
  image?: string;
  sku?: string;
  marque?: string;
  codeBarres?: string;
  images?: string[];
  couleurs?: VarianteCouleur[];
  formats?: VarianteFormat[];
  ancienPrix?: number;
  remiseCarteFidelite?: number;
  badge?: string;
  nouveaute?: boolean;
  populaire?: boolean;
  note?: number;
  nombreAvis?: number;
  disponible?: boolean;
  packNbPieces?: number;
  packPrix?: number;
  categorieIcone?: string;
  categorieCouleur?: string;
  versionNumerique?: boolean;
  prixNumerique?: number;
  accesJusquau?: string;
  /** Composition d'un pack multi-produits (badge "Pack") — `produit` peuplé côté backend
   *  (catalogue.controller.js) avec seulement { image, titre } ; null si le produit source a été
   *  supprimé depuis la création du pack. */
  packItems?: { produit?: { image?: string; titre?: string } | null; titre: string; quantite: number }[];
}

/** Forme brute renvoyée par GET /api/catalogue/documents. */
interface DocumentApi extends Omit<ProduitApi, 'stock'> {
  gratuit?: boolean;
  /** Id du DocumentNumerique caisse source — présent uniquement si publié depuis la page
   *  caisse « Fournisseurs » (null pour un document créé via l'écran Admin catalogue). */
  documentCaisseId?: string | null;
  auteur?: string;
  editeur?: string;
  annee?: number;
  faculte?: string;
  filiere?: string;
  semestre?: string;
  matiereEnseignee?: string;
  nombrePages?: number;
  langue?: string;
  formatDocument?: string;
  apercuDisponible?: boolean;
}

export interface SousCategorieArbre {
  _id: string;
  nom: string;
}

/** Forme renvoyée par GET /api/catalogue/categories — catégorie réelle avec ses
 *  sous-catégories actives déjà rattachées (jointure faite côté backend). Alimente aussi
 *  bien le mega-menu du Header que les filtres. */
export interface CategorieArbre {
  _id: string;
  nom: string;
  description: string;
  icone: string;
  couleur: string;
  image: string;
  type: Domaine;
  ordre: number;
  actif: boolean;
  sousCategories: SousCategorieArbre[];
}

const ICONE_DEFAUT: Record<Domaine, { icone: string; iconeBg: string }> = {
  documents: { icone: 'fa-book', iconeBg: '#EFF6FF' },
  fournitures: { icone: 'fa-box', iconeBg: '#F5F3FF' }
};


/**
 * Détection des catégories "Fournitures" traitées comme des sections à part (Livre → Documents
 * numériques, Jeux, Soutenance — voir header.component.ts et boutique.component.ts). `categorie`
 * est un texte libre saisi par l'admin en caisse (CategorieCaisse/CategorieSite : aucun enum, pas
 * de valeur par défaut), donc jamais garanti d'être exactement "Livre"/"Jeux"/"Soutenance" — une
 * correspondance par sous-chaîne (insensible à la casse/espaces) évite qu'une saisie comme
 * "Livres", "Livre scolaire" ou "LIVRE " passe à travers une égalité stricte et atterrisse par
 * erreur dans Fournitures scolaires. Exportées ici (plutôt que dupliquées dans les deux
 * composants) pour que le Header et la Boutique classent toujours un même produit de la même
 * façon.
 */
export function estCategorieLivre(categorie: string | undefined | null): boolean {
  const c = (categorie || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .trim().toLowerCase();
  // "protège-livre" / "protège livres" : couverture plastique de protection = fourniture
  // scolaire, jamais un ouvrage — le mot "livre(s)" y est présent mais ne fait pas du produit
  // un document (bug : "protege livres vertex" apparaissait dans la vue Documents).
  if (c.includes('protege') || c.includes('couvre-livre') || c.includes('couvre livre')) return false;
  // Mot entier "livre"/"livres" (et non une sous-chaîne comme "livraison" ou "délivré").
  return /\blivres?\b/.test(c);
}

/**
 * Variante "Livre" appliquée à un produit entier (catégorie OU sous-catégorie) : un produit
 * catégorisé "Droit" en caisse mais dont la sous-catégorie est "Livre concours" (ouvrage papier
 * plutôt que fourniture) doit lui aussi rejoindre Documents numériques, même si sa catégorie
 * parente ne contient pas "livre".
 */
export function estProduitCategorieLivre(p: { categorie?: string; sousCategorie?: string }): boolean {
  return estCategorieLivre(p.categorie) || estCategorieLivre(p.sousCategorie);
}

/**
 * Mots-clés (sous-chaîne, insensible casse/espaces/accents) de catégorie/sous-catégorie caisse
 * dont les produits sont des ouvrages/annales et s'affichent dans la vue Documents plutôt que
 * Fournitures scolaires : toute la branche caisse "Droit" (sous-catégories "Examen", "Livre
 * concours", "Code juridique"), "Prépa" et "Révision comptable CES" — entièrement composées de
 * cours/TD/examens/synthèses/résumés, sous toutes leurs sous-catégories (Comptabilité, Finance,
 * Audit, Gestion, Fiscalité, Droit...), sans aucune fourniture physique constatée — qui
 * s'affichaient donc à tort dans le carrousel "Fournitures scolaires" de l'accueil avant cet
 * ajout. Ajouter ici d'autres branches juridiques/documentaires au besoin.
 */
const MOTS_CLES_DOCUMENT = ['droit', 'examen', 'livre concours', 'code juridique', 'prepa', 'revision comptable'];

/** Un produit caisse (catégorie OU sous-catégorie) relève-t-il de la vue Documents ? Couvre les
 *  ouvrages "Livre" (voir estProduitCategorieLivre) et les branches ci-dessus (MOTS_CLES_DOCUMENT,
 *  comparées accents retirés pour couvrir "Révision comptable"/"Prépa" sans dupliquer chaque
 *  variante accentuée). */
export function estProduitDocument(p: { categorie?: string; sousCategorie?: string }): boolean {
  if (estProduitCategorieLivre(p)) return true;
  const norm = (v: string | undefined) => (v || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .trim().toLowerCase();
  const cat = norm(p.categorie);
  const sc  = norm(p.sousCategorie);
  return MOTS_CLES_DOCUMENT.some(k => cat.includes(k) || sc.includes(k));
}
export function estCategorieJeux(categorie: string | undefined | null): boolean {
  return (categorie || '').trim().toLowerCase().includes('jeu');
}
export function estCategorieSoutenance(categorie: string | undefined | null): boolean {
  return (categorie || '').trim().toLowerCase().includes('soutenance');
}
/** Accessoires informatiques : le menu pointe sur la catégorie caisse ("accessoir informatique")
 *  alors que les produits publiés portent la catégorie site choisie en caisse ("accesoir info") —
 *  libellés libres, on matche donc "informatique" ou le mot "info". */
export function estCategorieInformatique(categorie: string | undefined | null): boolean {
  const c = (categorie || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  return c.includes('informatique') || /\binfo\b/.test(c);
}

@Injectable({ providedIn: 'root' })
export class CatalogueService {

  /**
   * Catalogue réel (Produit/DocumentCatalogue backend), chargé de façon asynchrone à la
   * construction du service. Propriété publique synchrone conservée à l'identique (les
   * consommateurs — Boutique, Fiche produit — filtrent/trient déjà tout côté client sur ce
   * tableau) : ils n'ont besoin d'aucun changement, seule une réassignation se produit une
   * fois le chargement terminé.
   */
  produits: Produit[] = [];
  /** Arbre catégories → sous-catégories réel (Header mega-menu, formulaires admin en cascade). */
  categories: CategorieArbre[] = [];
  chargement: boolean = true;
  erreurChargement: string = '';

  private pretSubject = new BehaviorSubject<boolean>(false);
  /** Émet `true` une fois le premier chargement terminé (succès ou échec) — à utiliser pour
   *  différer un `getById()` sur un chargement à froid (lien direct/rafraîchissement). */
  pret$ = this.pretSubject.asObservable();

  constructor(private http: HttpClient) {
    this.charger();
  }

  /** Noms (normalisés) des catégories de la taxonomie « Documents » du site. */
  private categoriesDocuments = new Set<string>();

  private cleUniforme(v: string | undefined | null): string {
    return (v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  /** Document universitaire vendu comme produit (publié depuis la page caisse « Produits » sous
   *  une catégorie « Documents ») : proposé en version Papier ou Numérique. Les documents du
   *  catalogue numérique (domaine `documents`) ne sont pas concernés. */
  estDocumentUniversitaire(p: Produit): boolean {
    return p.domaine === 'fournitures' && p.prix > 0 && !!p.categorie
      && this.categoriesDocuments.has(this.cleUniforme(p.categorie));
  }

  /**
   * Recharge le catalogue depuis le backend — appelée à chaque visite de la Boutique
   * (voir boutique.component.ts#ngOnInit) pour refléter les changements admin sans qu'aucune
   * modification de code ne soit nécessaire. Ce n'est pas du temps réel/push (aucune
   * infrastructure WebSocket dans ce projet) : les changements apparaissent à la prochaine
   * visite de la page, pas instantanément sur un onglet déjà ouvert.
   */
  actualiser(): void {
    this.charger();
  }

  private charger(): void {
    forkJoin({
      produits: this.http.get<ProduitApi[]>(`${environment.apiUrl}/catalogue/produits`),
      documents: this.http.get<DocumentApi[]>(`${environment.apiUrl}/catalogue/documents`),
      categories: this.http.get<CategorieArbre[]>(`${environment.apiUrl}/catalogue/categories`),
      site: this.http.get<{ categories: { nom: string }[] }>(`${environment.apiUrl}/catalogue/categories-site`)
        .pipe(catchError(() => of({ categories: [] as { nom: string }[] })))
    }).subscribe({
      next: ({ produits, documents, categories, site }) => {
        this.categoriesDocuments = new Set((site.categories || []).map(c => this.cleUniforme(c.nom)).filter(n => n));
        this.produits = [
          ...documents.map(d => this.mapDocument(d)),
          ...produits.map(p => this.mapProduit(p))
        ];
        this.categories = categories.map(c => ({ ...c, sousCategories: c.sousCategories || [] }));
        this.chargement = false;
        this.pretSubject.next(true);
      },
      error: () => {
        this.erreurChargement = 'Impossible de charger le catalogue pour le moment.';
        this.chargement = false;
        this.pretSubject.next(true);
      }
    });
  }

  private mapProduit(p: ProduitApi): Produit {
    const defaut = ICONE_DEFAUT.fournitures;
    // Vente Pièce / Pack : le nombre de pièces par pack vient EXCLUSIVEMENT de la fiche produit
    // caisse (section "Pack", champ packNbPieces). S'il est absent en base, la vente au pack est
    // inactive (bouton "Pack" désactivé côté Boutique) — aucune valeur par défaut.
    // Prix pack = packVente si saisi, sinon prix pièce × nb de pièces (simple lot, sans remise).
    const prixPiece = p.prix || 0;
    const packNbCaisse = (p.packNbPieces ?? 0) > 0 ? (p.packNbPieces as number) : undefined;
    const packPrix = (prixPiece > 0 && packNbCaisse !== undefined)
      ? ((p.packPrix ?? 0) > 0 ? (p.packPrix as number) : Math.round(prixPiece * packNbCaisse * 1000) / 1000)
      : undefined;

    return {
      id: this.hashId(p._id),
      mongoId: p._id,
      titre: p.titre || '',
      domaine: 'fournitures',
      categorie: p.categorie || '',
      sousCategorie: p.sousCategorie || undefined,
      sousSousCategorie: p.sousSousCategorie || undefined,
      prix: p.prix || 0,
      gratuit: (p.prix || 0) === 0,
      type: p.type || '',
      sku: p.sku || '',
      icone: p.categorieIcone || defaut.icone,
      iconeBg: p.categorieCouleur || defaut.iconeBg,
      badge: p.badge || undefined,
      nouveaute: p.nouveaute,
      populaire: p.populaire,
      ancienPrix: p.ancienPrix,
      remiseCarteFidelite: p.remiseCarteFidelite || 0,
      // Le backend est la seule source de vérité pour la disponibilité (même logique que
      // mapDocument juste en dessous) — le stock n'est qu'informatif ici : un produit publié
      // depuis la caisse doit rester achetable même si son stock caisse n'a pas encore été
      // renseigné/reçu, tant que rien ne l'a explicitement marqué indisponible.
      disponible: p.disponible !== false,
      packNbPieces: packNbCaisse,
      packPrix,
      versionNumerique: !!p.versionNumerique,
      prixNumerique: p.prixNumerique || undefined,
      accesJusquau: p.accesJusquau || undefined,
      note: p.note,
      nombreAvis: p.nombreAvis,
      marque: p.marque || undefined,
      codeBarres: p.codeBarres || undefined,
      stock: p.stock,
      // Image principale (p.image, "Image du produit" en caisse) en premier, suivie de la
      // galerie "Ajouter sur Site Internet" (p.images, voir syncProduitSite.js) — les deux
      // champs sont saisis séparément en caisse et peuvent contenir des photos différentes ; ne
      // garder que la galerie (comme avant) faisait disparaître l'image principale dès qu'une
      // galerie existait. Dédoublonnée si la principale a aussi été ajoutée dans la galerie.
      images: (() => {
        const galerie = (p.images || []).filter(img => img !== p.image);
        const toutes = p.image ? [p.image, ...galerie] : galerie;
        return toutes.length > 0 ? toutes : undefined;
      })(),
      description: p.description || undefined,
      couleurs: p.couleurs && p.couleurs.length > 0 ? p.couleurs : undefined,
      formats: p.formats && p.formats.length > 0 ? p.formats : undefined,
      // Composition du pack (produits inclus) : titre repris du produit source si toujours
      // existant, sinon celui figé à la création du pack (voir packItemSchema côté backend).
      packItems: p.packItems && p.packItems.length > 0
        ? p.packItems.map(it => ({
            titre: it.produit?.titre || it.titre,
            quantite: it.quantite,
            image: it.produit?.image || undefined
          }))
        : undefined
    };
  }

  private mapDocument(d: DocumentApi): Produit {
    const defaut = ICONE_DEFAUT.documents;
    return {
      id: this.hashId(d._id),
      mongoId: d._id,
      titre: d.titre || '',
      domaine: 'documents',
      categorie: d.categorie || '',
      sousCategorie: d.sousCategorie || undefined,
      prix: d.gratuit ? 0 : (d.prix || 0),
      gratuit: !!d.gratuit,
      type: d.type || '',
      sku: d.sku || '',
      icone: d.categorieIcone || defaut.icone,
      iconeBg: d.categorieCouleur || defaut.iconeBg,
      badge: d.badge || (d.gratuit ? 'Gratuit' : undefined),
      nouveaute: d.nouveaute,
      populaire: d.populaire,
      ancienPrix: d.ancienPrix,
      disponible: d.disponible !== false,
      note: d.note,
      nombreAvis: d.nombreAvis,
      origineCaisse: !!d.documentCaisseId,
      images: d.image ? [d.image] : undefined,
      description: d.description || undefined,
      auteur: d.auteur || undefined,
      editeur: d.editeur || undefined,
      annee: d.annee,
      faculte: d.faculte || undefined,
      filiere: d.filiere || undefined,
      semestre: d.semestre || undefined,
      matiereEnseignee: d.matiereEnseignee || undefined,
      nombrePages: d.nombrePages,
      langue: d.langue || undefined,
      formatDocument: (d.formatDocument as 'Papier' | 'PDF') || undefined,
      apercuDisponible: d.apercuDisponible
    };
  }

  /** Hash 32 bits stable (même algorithme que `idDepuisTitre` dans
   *  user/commandes/commandes.component.ts) appliqué au vrai `_id` Mongo : évite de propager
   *  un id de type string dans toute la chaîne panier → commande → document déjà construite
   *  autour d'un `id: number`. Collision négligeable à l'échelle de ce catalogue. */
  private hashId(mongoId: string): number {
    let hash = 0;
    for (let i = 0; i < mongoId.length; i++) {
      hash = (hash * 31 + mongoId.charCodeAt(i)) | 0;
    }
    return Math.abs(hash);
  }

  getById(id: number): Produit | undefined {
    return this.produits.find(p => p.id === id);
  }

  formatPrix(v: number): string {
    if (v === 0) return 'Gratuit';
    return formaterPrix(v);
  }

  reference(p: { id: number }): string {
    return 'REF-' + String(p.id).padStart(4, '0');
  }

  pourcentagePromo(p: Produit): number {
    if (!p.ancienPrix || p.ancienPrix <= p.prix) return 0;
    return Math.round((1 - p.prix / p.ancienPrix) * 100);
  }
}
