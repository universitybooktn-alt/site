import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { forkJoin, of, Subscription } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { CartService } from '../services/cart.service';
import { CompareService } from '../services/compare.service';
import { CatalogueService, Domaine, Produit, estProduitDocument, estCategorieJeux, estCategorieSoutenance } from '../services/catalogue.service';
import { CategoriesSiteService } from '../services/categories-site.service';
import { CategoriesCaisseService } from '../services/categories-caisse.service';
import { formaterPrix } from '../shared/prix.util';

interface HeroGalleryImage {
  /** Emplacement attendu pour une future photo grand format. */
  image: string;
  /** Dégradé de repli affiché tant que le fichier ci-dessus n'existe pas encore dans assets/images. */
  gradient: string;
  label: string;
}

interface HeroStat {
  emoji: string;
  valeur: string;
  label: string;
}

interface CategorieSection {
  key: Domaine;
  titre: string;
  description: string;
  icone: string;
  image: string;
  gradient: string;
  /** Emplacement attendu pour une future animation Lottie (assets/lottie/*.json) — repli en icône animée tant qu'absente. */
  lottiePath: string;
  ctaLabel: string;
  lien: string;
  carouselTitre: string;
  /** queryParams du lien "carte" / "Voir tout" — remplace le simple {domaine: key} par défaut pour
   *  les sous-sections (Documents Payants/Gratuits, Soutenance, Jeux), voir header.component.html
   *  pour les mêmes paramètres attendus par boutique.component.ts. C'est aussi la seule source du
   *  filtrage du carrousel (voir produitsDe) : ce qu'il montre = ce que "Voir tout" ouvre. */
  queryParams: Record<string, string>;
}

interface Avantage {
  icone: string;
  titre: string;
  description: string;
}

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css']
})
export class HomeComponent implements OnInit, OnDestroy {

  constructor(
    private cartService: CartService,
    private compareService: CompareService,
    public catalogueService: CatalogueService,
    private categoriesSiteService: CategoriesSiteService,
    private categoriesCaisseService: CategoriesCaisseService,
    private router: Router,
    private translate: TranslateService
  ) {}

  /** `cat.titre` porte une CLÉ de traduction (voir categorySections ci-dessous) : un pipe
   *  `| translate` n'est pas utilisable dans une expression d'action `(click)="..."` (Angular
   *  l'interdit) — on traduit donc ici avant de transmettre le libellé affiché au panier/comparateur. */
  traduire(cle: string): string {
    return this.translate.instant(cle);
  }

  /** Noms de catégories présents À LA FOIS dans la taxonomie "Documents" (sur site) et dans celle
   *  des fournitures caisse — normalisés. Un produit de ce type n'apparaît alors QUE dans le
   *  carrousel "Documents", jamais dans "Fournitures scolaires" (voir calculerProduitsDe). */
  private nomsCategoriesCommunes = new Set<string>();

  /** Produits de chaque section, calculés une seule fois (au chargement du catalogue et des
   *  catégories communes) plutôt qu'à chaque cycle de détection de changement — sinon `*ngFor`
   *  rescanne tout le catalogue pour les 6 sections à chaque tick, d'où des carrousels qui
   *  "sautent" pendant les chargements asynchrones. */
  private produitsParSection = new Map<CategorieSection, Produit[]>();

  private readonly abos = new Subscription();

  promoImage = 'assets/images/documents.svg';

  // ── Hero : galerie grand format (colonne droite) ──
  heroImgActif = 0;
  private heroGalleryTimer?: ReturnType<typeof setInterval>;
  private heroTouchStartX = 0;

  // `label` porte une CLÉ de traduction (voir home.component.html, pipe `| translate`) plutôt
  // que le texte final — même principe que categorySections/pourquoiNous/avantages ci-dessous.
  heroGalleryImages: HeroGalleryImage[] = [
    { image: 'assets/images/hero.jpg', gradient: 'linear-gradient(150deg, #8B5CF6 0%, #6D28D9 100%)', label: 'home.hero.gallery.supplies' },
    { image: 'assets/images/img.jpg',      gradient: 'linear-gradient(150deg, #F59E0B 0%, #B45309 100%)', label: 'home.hero.gallery.notebooks' },
    { image: 'assets/images/img1.jpg',       gradient: 'linear-gradient(150deg, #0EA5E9 0%, #0369A1 100%)', label: 'home.hero.gallery.pens' },
    { image: 'assets/images/img2.jpg',    gradient: 'linear-gradient(150deg, #EC4899 0%, #9D174D 100%)', label: 'home.hero.gallery.bags' },
    { image: 'assets/images/img3.jpg',gradient: 'linear-gradient(150deg, #64748B 0%, #334155 100%)', label: 'home.hero.gallery.calculators' },
    { image: 'assets/images/img4.jpg',       gradient: 'linear-gradient(150deg, #1B2430 0%, #0D1218 100%)', label: 'home.hero.gallery.books' },
    { image: 'assets/images/hero4.jpg',    gradient: 'linear-gradient(150deg, #8C2433 0%, #6E1726 100%)', label: 'home.hero.gallery.digitalDocs' },
    { image: 'assets/images/hero5.jpg',          gradient: 'linear-gradient(150deg, #0F3B4C 0%, #164E63 100%)', label: 'home.hero.gallery.ebooks' },
    { image: 'assets/images/hero6.jpg',    gradient: 'linear-gradient(150deg, #14532D 0%, #166534 100%)', label: 'home.hero.gallery.templates' },
  ];

  heroStats: HeroStat[] = [
    { emoji: '📚', valeur: '500+',  label: 'home.hero.stats.products' },
    { emoji: '📄', valeur: '300+',  label: 'home.hero.stats.documents' },
    { emoji: '👨‍🎓', valeur: '2500+', label: 'home.hero.stats.clients' },
    { emoji: '⭐', valeur: '98%',   label: 'home.hero.stats.satisfaction' },
  ];

  get heroImgSecondaire1(): number {
    return (this.heroImgActif + 1) % this.heroGalleryImages.length;
  }

  get heroImgSecondaire2(): number {
    return (this.heroImgActif + 2) % this.heroGalleryImages.length;
  }

  // `titre`/`description`/`ctaLabel`/`carouselTitre` portent des CLÉS de traduction (voir
  // home.component.html, pipe `| translate`), jamais le texte final directement.
  categorySections: CategorieSection[] = [
    {
      key: 'fournitures',
      titre: 'home.categories.supplies.title',
      description: 'home.categories.supplies.description',
      icone: 'fa-backpack',
      image: 'assets/images/scolair.jpg',
      gradient: 'linear-gradient(160deg, #8B5CF6 0%, #7C3AED 45%, #5B21B6 100%)',
      lottiePath: 'assets/images/Back.json',
      ctaLabel: 'home.categories.supplies.cta',
      lien: '/boutique',
      carouselTitre: 'home.categories.supplies.carousel',
      queryParams: { domaine: 'fournitures' }
    },
    {
      key: 'documents',
      titre: 'home.categories.documents.title',
      description: 'home.categories.documents.description',
      icone: 'fa-book-open',
      image: 'assets/images/d.jpg',
      gradient: 'linear-gradient(160deg, #232B36 0%, #1B2430 50%, #0D1218 100%)',
      lottiePath: 'assets/images/Document.json',
      ctaLabel: 'home.categories.documents.cta',
      lien: '/boutique',
      carouselTitre: 'home.categories.documents.carousel',
      queryParams: { domaine: 'documents' }
    },
    {
      key: 'documents',
      titre: 'home.categories.paidDocs.title',
      description: 'home.categories.paidDocs.description',
      icone: 'fa-file-invoice',
      image: 'assets/images/d.jpg',
      gradient: 'linear-gradient(160deg, #B45309 0%, #92400E 50%, #78350F 100%)',
      lottiePath: 'assets/images/Document.json',
      ctaLabel: 'home.categories.paidDocs.cta',
      lien: '/boutique',
      carouselTitre: 'home.categories.paidDocs.carousel',
      queryParams: { domaine: 'documents', payant: '1' }
    },
    {
      key: 'documents',
      titre: 'home.categories.freeDocs.title',
      description: 'home.categories.freeDocs.description',
      icone: 'fa-file',
      image: 'assets/images/d.jpg',
      gradient: 'linear-gradient(160deg, #16A34A 0%, #15803D 50%, #14532D 100%)',
      lottiePath: 'assets/images/Document.json',
      ctaLabel: 'home.categories.freeDocs.cta',
      lien: '/boutique',
      carouselTitre: 'home.categories.freeDocs.carousel',
      queryParams: { domaine: 'documents', gratuit: '1' }
    },
    {
      key: 'fournitures',
      titre: 'home.categories.soutenance.title',
      description: 'home.categories.soutenance.description',
      icone: 'fa-graduation-cap',
      image: 'assets/images/scolair.jpg',
      gradient: 'linear-gradient(160deg, #0EA5E9 0%, #0369A1 50%, #0C4A6E 100%)',
      lottiePath: 'assets/images/Back.json',
      ctaLabel: 'home.categories.soutenance.cta',
      lien: '/boutique',
      carouselTitre: 'home.categories.soutenance.carousel',
      queryParams: { domaine: 'fournitures', categorie: 'Soutenance' }
    },
    {
      key: 'fournitures',
      titre: 'home.categories.games.title',
      description: 'home.categories.games.description',
      icone: 'fa-dice',
      image: 'assets/images/scolair.jpg',
      gradient: 'linear-gradient(160deg, #EC4899 0%, #BE185D 50%, #831843 100%)',
      lottiePath: 'assets/images/Back.json',
      ctaLabel: 'home.categories.games.cta',
      lien: '/boutique',
      carouselTitre: 'home.categories.games.carousel',
      queryParams: { domaine: 'fournitures', categorie: 'Jeux' }
    }
  ];

  /** Même classement d'une vue Boutique qu'un produit du catalogue — repris tel quel de
   *  boutique.component.ts#vueDeProduit pour que le carrousel d'accueil montre exactement ce que
   *  le lien "Voir tout" (mêmes queryParams) ouvrira. */
  private vueDeProduit(p: Produit): Domaine {
    if (p.domaine === 'documents') return 'documents';
    // La taxonomie "Documents" du site (CategorieSite) fait foi dès qu'elle est chargée : un produit
    // publié sous une de ces catégories est un document, tous les autres sont des fournitures —
    // même règle que boutique.component.ts#vueDeProduit. Sans cela, des documents dont le libellé
    // n'a aucun mot-clé ("Ihec", "prépa"…) s'affichaient dans « Fournitures scolaires ».
    if (this.nomsCategoriesSite.size > 0) {
      return this.nomsCategoriesSite.has(this.cleUniforme(p.categorie)) ? 'documents' : 'fournitures';
    }
    // Repli le temps du 1er rendu (avant la réponse de /catalogue/categories-site) : mots-clés.
    return estProduitDocument(p) ? 'documents' : 'fournitures';
  }

  /** Noms (normalisés) des catégories de la taxonomie "Documents" du site. */
  private nomsCategoriesSite = new Set<string>();

  private cleUniforme(v: string | undefined | null): string {
    return (v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .trim().toLowerCase().replace(/\s+/g, ' ');
  }

  /** Un produit relève-t-il de la catégorie d'une section ? Comparaison tolérante (casse /
   *  accents / espaces) et, pour "Soutenance" / "Jeux" — texte libre côté caisse, jamais garanti
   *  d'être exactement "Soutenance"/"Jeux" ("Soutenances", "Jeux éducatifs"…) — correspondance
   *  par mot-clé, mêmes règles que boutique.component.ts#correspondCategorie. Sans cela le
   *  carrousel Soutenance restait vide dès que la catégorie caisse s'écartait d'un caractère. */
  private correspondCategorie(p: Produit, categorie: string): boolean {
    const cible = (categorie || '').trim().toLowerCase();
    if (cible === 'soutenance') return estCategorieSoutenance(p.categorie);
    if (cible === 'jeux' || cible === 'jeu') return estCategorieJeux(p.categorie);
    return (p.categorie || '').localeCompare(categorie || '', 'fr', { sensitivity: 'base' }) === 0;
  }

  /** Produits du carrousel d'une section — valeur mise en cache (voir recalculerSections),
   *  recalculée seulement quand le catalogue ou les catégories communes changent. */
  produitsDe(cat: CategorieSection): Produit[] {
    return this.produitsParSection.get(cat) ?? [];
  }

  /** Produits réels affichés dans le carrousel d'une section : appliqués les MÊMES filtres que
   *  boutique.component.ts#produitsFiltres à partir des `queryParams` de la section (domaine,
   *  categorie / sousCategorie / sousSousCategorie, payant / gratuit, + restriction aux
   *  documents publiés depuis la caisse pour Documents Payants/Gratuits). Nouveautés / best-sellers
   *  d'abord, 6 max. Alimenté par CatalogueService (tout produit caisse publié via "Ajouter sur
   *  Site Internet", voir syncProduitSite.js côté backend). */
  private calculerProduitsDe(cat: CategorieSection): Produit[] {
    const qp = cat.queryParams;
    const vue: Domaine = (qp['domaine'] === 'documents' || qp['domaine'] === 'fournitures') ? qp['domaine'] : cat.key;
    const categorie = qp['categorie'] || '';
    const sousCategorie = qp['sousCategorie'] || '';
    const sousSousCategorie = qp['sousSousCategorie'] || '';
    const gratuitSeul = qp['gratuit'] === '1';
    const payantSeul = qp['payant'] === '1';
    // Voir boutique.component.ts : les vues "Documents Payants/Gratuits" du Header ne montrent que
    // les documents publiés depuis la page caisse "Fournisseurs" (Produit.origineCaisse).
    const documentsSourceCaisse = vue === 'documents' && (payantSeul || gratuitSeul);

    // Sections "généralistes" (uniquement un domaine, sans catégorie ni payant/gratuit —
    // "Fournitures scolaires" et "Documents universitaires").
    const sectionGeneraliste = !categorie && !sousCategorie && !sousSousCategorie && !payantSeul && !gratuitSeul;

    // Catégorie présente À LA FOIS dans "Documents" (sur site) et dans "Fournitures" (caisse) :
    // le produit relève alors de Documents (voir chargerCategoriesCommunes).
    const estCategorieCommune = (p: Produit) =>
      this.nomsCategoriesCommunes.has((p.categorie || '').trim().toLowerCase());

    const dansLaVue = (p: Produit) => {
      // Sections fines : alignement exact sur "Voir tout" (vueDeProduit).
      if (!sectionGeneraliste) return this.vueDeProduit(p) === vue;
      // "Documents universitaires" : domaine documents + ouvrages "Livre"/"Droit" saisis en
      // fournitures mais classés comme documents (estProduitDocument, via vueDeProduit) + les
      // produits d'une catégorie partagée avec Fournitures (retirés du carrousel Fournitures
      // ci-dessous — ils doivent réapparaître ici, sinon ils disparaissent de l'accueil).
      if (vue === 'documents') return this.vueDeProduit(p) === 'documents' || estCategorieCommune(p);
      // "Fournitures scolaires" : uniquement de vraies fournitures — jamais un document
      // (catégories de la taxonomie Documents du site, ni ouvrages "Livre").
      return p.domaine === 'fournitures' && this.vueDeProduit(p) === 'fournitures';
    };

    // La section généraliste "Fournitures scolaires" ne reprend pas ce qui a déjà sa propre
    // section dédiée plus bas (Soutenance, Jeux) ni les ouvrages classés comme documents
    // (branche "Livre"/"Droit") — ces produits n'apparaissent que dans leur carrousel spécifique.
    const estSousSectionDediee = (p: Produit) =>
      sectionGeneraliste && vue === 'fournitures'
      && (estProduitDocument(p) || estCategorieJeux(p.categorie) || estCategorieSoutenance(p.categorie));

    // ... et pas non plus une catégorie partagée avec "Documents" (affichée uniquement dans
    // le carrousel Documents, voir dansLaVue).
    const estCategorieCommuneDocuments = (p: Produit) =>
      sectionGeneraliste && vue === 'fournitures' && estCategorieCommune(p);

    // La section généraliste "Documents universitaires" ne reprend PAS les documents numériques
    // publiés depuis la caisse (Produit.origineCaisse) : ceux-ci ont déjà leurs propres
    // carrousels "Documents payants" et "Documents gratuits" juste en dessous.
    const estDocumentPayantOuGratuit = (p: Produit) =>
      sectionGeneraliste && vue === 'documents' && !!p.origineCaisse;

    return this.catalogueService.produits
      .filter(dansLaVue)
      .filter(p => !estSousSectionDediee(p))
      .filter(p => !estCategorieCommuneDocuments(p))
      .filter(p => !estDocumentPayantOuGratuit(p))
      .filter(p => !categorie || this.correspondCategorie(p, categorie))
      .filter(p => !sousCategorie || p.sousCategorie === sousCategorie)
      .filter(p => !sousSousCategorie || p.sousSousCategorie === sousSousCategorie)
      .filter(p => !gratuitSeul || p.gratuit)
      .filter(p => !payantSeul || !p.gratuit)
      .filter(p => !documentsSourceCaisse || p.origineCaisse)
      .sort((a, b) => (+!!b.populaire - +!!a.populaire) || (+!!b.nouveaute - +!!a.nouveaute))
      .slice(0, 6);
  }

  trackById(_index: number, item: Produit): number {
    return item.id;
  }

  // `titre`/`description` portent des clés de traduction (voir home.component.html).
  pourquoiNous: Avantage[] = [
    { icone: 'fa-book-open-reader', titre: 'home.why.items.selection.title', description: 'home.why.items.selection.description' },
    { icone: 'fa-bolt', titre: 'home.why.items.fast.title', description: 'home.why.items.fast.description' },
    { icone: 'fa-shield-halved', titre: 'home.why.items.trust.title', description: 'home.why.items.trust.description' },
    { icone: 'fa-headset', titre: 'home.why.items.support.title', description: 'home.why.items.support.description' }
  ];

  avantages: Avantage[] = [
    { icone: 'fa-shield-halved', titre: 'home.advantages.items.securePayment.title', description: 'home.advantages.items.securePayment.description' },
    { icone: 'fa-truck-fast', titre: 'home.advantages.items.fastDelivery.title', description: 'home.advantages.items.fastDelivery.description' },
    { icone: 'fa-headset', titre: 'home.advantages.items.support247.title', description: 'home.advantages.items.support247.description' },
    { icone: 'fa-award', titre: 'home.advantages.items.quality.title', description: 'home.advantages.items.quality.description' },
    { icone: 'fa-arrow-rotate-left', titre: 'home.advantages.items.easyReturns.title', description: 'home.advantages.items.easyReturns.description' },
    { icone: 'fa-wallet', titre: 'home.advantages.items.cod.title', description: 'home.advantages.items.cod.description' }
  ];

  ngOnInit(): void {
    // Recharge le catalogue à chaque visite de l'accueil (même principe que
    // boutique.component.ts#ngOnInit) : reflète les produits publiés/dépubliés côté admin ou
    // caisse sans qu'aucun code n'ait besoin d'être changé.
    this.catalogueService.actualiser();
    // Recalcule les carrousels dès que le catalogue est prêt (et à chaque rechargement).
    this.abos.add(this.catalogueService.pret$.subscribe(() => this.recalculerSections()));
    this.chargerCategoriesCommunes();
    this.demarrerGalerieAutoplay();
  }

  /** Calcule l'intersection des noms de catégories "Documents" (sur site) et "Fournitures"
   *  (caisse) — même règle que header.component.ts#nomsCategoriesDocuments : une catégorie
   *  présente dans les deux relève de "Documents" et est retirée du carrousel Fournitures. */
  private chargerCategoriesCommunes(): void {
    const norm = (v: string | undefined) => (v || '').trim().toLowerCase();
    this.abos.add(
      forkJoin({
        site: this.categoriesSiteService.list().pipe(catchError(() => of({ categories: [] }))),
        caisse: this.categoriesCaisseService.list().pipe(catchError(() => of({ categories: [] })))
      }).subscribe(({ site, caisse }) => {
        this.nomsCategoriesSite = new Set(site.categories.map(c => this.cleUniforme(c.nom)).filter(n => n));
        const nomsCaisse = new Set(caisse.categories.map(c => norm(c.nom)));
        this.nomsCategoriesCommunes = new Set(
          site.categories.map(c => norm(c.nom)).filter(n => n && nomsCaisse.has(n))
        );
        this.recalculerSections();
      })
    );
  }

  /** (Re)calcule et met en cache les produits de chaque section. */
  private recalculerSections(): void {
    for (const cat of this.categorySections) {
      this.produitsParSection.set(cat, this.calculerProduitsDe(cat));
    }
  }

  ngOnDestroy(): void {
    if (this.heroGalleryTimer) clearInterval(this.heroGalleryTimer);
    this.abos.unsubscribe();
  }

  private demarrerGalerieAutoplay(): void {
    this.heroGalleryTimer = setInterval(() => this.galerieSuivante(), 4500);
  }

  pauseGalerieAutoplay(): void {
    if (this.heroGalleryTimer) clearInterval(this.heroGalleryTimer);
  }

  reprendreGalerieAutoplay(): void {
    this.pauseGalerieAutoplay();
    this.demarrerGalerieAutoplay();
  }

  allerAGalerieImage(i: number): void {
    this.heroImgActif = i;
  }

  galerieSuivante(): void {
    this.heroImgActif = (this.heroImgActif + 1) % this.heroGalleryImages.length;
  }

  galeriePrecedente(): void {
    this.heroImgActif = (this.heroImgActif - 1 + this.heroGalleryImages.length) % this.heroGalleryImages.length;
  }

  onHeroTouchStart(event: TouchEvent): void {
    this.heroTouchStartX = event.changedTouches[0].clientX;
  }

  onHeroTouchEnd(event: TouchEvent): void {
    const deltaX = event.changedTouches[0].clientX - this.heroTouchStartX;
    if (Math.abs(deltaX) < 40) return;
    if (deltaX < 0) this.galerieSuivante();
    else this.galeriePrecedente();
  }

  faireDefiler(track: HTMLElement, direction: number): void {
    track.scrollBy({ left: direction * 300, behavior: 'smooth' });
  }

  formatPrix(v: number): string {
    if (v === 0) return 'Gratuit';
    return formaterPrix(v);
  }

  ajouterPanier(p: Produit, categorie: string): void {
    this.cartService.ajouter({
      id: p.id,
      titre: p.titre,
      categorie,
      prix: p.prix,
      icone: p.icone
    });
  }

  ouvrirCategorie(queryParams: Record<string, string>): void {
    this.router.navigate(['/boutique'], { queryParams });
  }

  estDansComparateur(id: number): boolean {
    return this.compareService.estDansComparateur(id);
  }

  toggleComparaison(p: Produit, categorie: string, event: Event): void {
    event.stopPropagation();
    this.compareService.toggle({
      id: p.id,
      titre: p.titre,
      categorie,
      prix: p.prix,
      icone: p.icone
    });
  }
}
