import { AfterViewInit, Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { CartService } from '../services/cart.service';
import { AuthService, AuthUser } from '../services/auth.service';
import { BoutiqueFavoritesService } from '../services/boutique-favorites.service';
import { NotificationsService, AppNotification } from '../services/notifications.service';
import { ConfirmDialogService } from '../services/confirm-dialog.service';
import { CategoriesSiteService, CategorieSiteDto } from '../services/categories-site.service';
import { CategoriesCaisseService, CategorieCaisseDto } from '../services/categories-caisse.service';
import { DocumentsService } from '../services/documents.service';
import { LangueService, CodeLangue } from '../services/langue.service';
import { photoUrl } from '../shared/photo-url.util';
import { formatCategorieLabel } from '../shared/format-label.util';
import { formaterPrix } from '../shared/prix.util';
import { ENTREPRISE } from '../config/entreprise.config';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.css']
})
export class HeaderComponent implements OnInit, OnDestroy, AfterViewInit {
  readonly entreprise = ENTREPRISE;
  /** Exposée au template pour l'affichage des catégories/sous-catégories (casse d'origine
   *  imprévisible côté caisse) — voir format-label.util.ts. */
  readonly formatLabel = formatCategorieLabel;

  isMobile: boolean = false;
  menuOpen: boolean = false;
  searchOpen: boolean = false;
  /** Codes de langue affichés dans le sélecteur (voir template). */
  readonly langues = ['FR', 'EN', 'AR'];
  cartCount: number = 0;
  cartTotal: string = formaterPrix(0);
  cartBump: boolean = false;
  scrolled: boolean = false;
  currentUser: AuthUser | null = null;

  /** true si le compte connecté (rattaché à un client caisse) possède au moins une autorisation
   *  de photocopie — le lien « Documents autorisés » du menu n'apparaît que dans ce cas. */
  aDocumentsAutorises: boolean = false;

  favorisCount: number = 0;

  notifications: AppNotification[] = [];
  notifOuvert: boolean = false;
  private notifSub!: Subscription;

  userMenuOuvert: boolean = false;

  /** Taxonomie "sur site" (Catégorie/Sous-Catégorie/Sous-Sous-Catégorie), pour le sous-menu
   *  au survol de "Documents" dans le mega-menu Boutique — voir CategoriesSiteService. */
  categoriesSite: CategorieSiteDto[] = [];

  /** Catégorie/Sous-Catégorie du formulaire produit caisse (voir CategoriesCaisseService), pour
   *  le sous-menu au survol de "Fournitures scolaires" dans le mega-menu Boutique. */
  categoriesCaisse: CategorieCaisseDto[] = [];

  /** Rayon actif du mega-menu Boutique (colonne de droite) : piloté au survol du rail. */
  megaDomaine: 'soutenance' | 'fournitures' | 'jeux' | 'informatique' = 'fournitures';

  /** Rayon actif du mega-menu « Documents universitaires » : catégories de documents du site,
   *  documents payants / gratuits, Document Master, documents autorisés. */
  megaDocs: 'documents' | 'payants' | 'gratuits' | 'master' | 'autorises' = 'documents';

  /** Catégories exclues de la liste "Fournitures scolaires" du mega-menu uniquement : elles ont
   *  déjà leur propre entrée dédiée dans le menu (liens Soutenance / Jeux) ou relèvent d'un autre
   *  regroupement (Livre → Documents). Comparaison insensible à la casse — les libellés caisse
   *  sont du texte libre ("JEUX", "jeux"…). N'affecte que ce sous-menu, pas les filtres Boutique. */
  private readonly categoriesCaisseExclues = ['soutenance', 'jeux', 'livre'];

  /** Noms des catégories de la taxonomie "Documents" (sur site), normalisés — sert à ne pas
   *  afficher une même catégorie dans les DEUX sous-menus : si une catégorie caisse porte le même
   *  nom qu'une catégorie Documents, elle n'apparaît que sous "Documents". */
  private get nomsCategoriesDocuments(): Set<string> {
    return new Set(this.categoriesSite.map(c => (c.nom || '').trim().toLowerCase()));
  }

  /** Liste "Fournitures scolaires" du mega-menu, privée des catégories gérées ailleurs
   *  (categoriesCaisseExclues) ET de celles déjà présentes dans la taxonomie "Documents". */
  get categoriesCaisseVisibles(): CategorieCaisseDto[] {
    const nomsDocuments = this.nomsCategoriesDocuments;
    return this.categoriesCaisse.filter(c => {
      const nom = (c.nom || '').trim().toLowerCase();
      return !this.categoriesCaisseExclues.includes(nom) && !nomsDocuments.has(nom)
        && !this.estCategorieInformatique(c);
    });
  }

  /** "Accessoire informatique" a sa propre entrée dans le rail du mega-menu (à côté de
   *  Fournitures / Soutenance / Jeux) : elle est donc retirée de la liste Fournitures. Libellé
   *  caisse en texte libre ("Accessoir informatique", "ACCESSOIRES INFORMATIQUE"…) → on matche
   *  sur "informatique". */
  private estCategorieInformatique(c: CategorieCaisseDto): boolean {
    return (c.nom || '').trim().toLowerCase().includes('informatique');
  }

  /** Catégorie caisse "Accessoire informatique" (null si absente) : fournit le lien et les
   *  sous-catégories de l'entrée dédiée du rail. */
  get categorieInformatique(): CategorieCaisseDto | null {
    return this.categoriesCaisse.find(c => this.estCategorieInformatique(c)) || null;
  }

  /** Équivalent tactile du survol desktop : clés des sections dépliées de l'accordéon Boutique
   *  mobile (ex: 'doc', 'doc:Droit', 'doc:Droit:examen', 'four', 'four:LIVRE') — le survol n'existe
   *  pas au tactile, chaque niveau se déplie/replie au tap plutôt qu'au survol. */
  private mobileExpanded = new Set<string>();

  toggleMobileExpand(key: string, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.mobileExpanded.has(key)) this.mobileExpanded.delete(key);
    else this.mobileExpanded.add(key);
  }

  isMobileExpanded(key: string): boolean {
    return this.mobileExpanded.has(key);
  }

  private cartSub!: Subscription;
  private authSub!: Subscription;
  private favSub!: Subscription;
  private bumpTimeout: any;

  constructor(
    private cartService: CartService,
    private authService: AuthService,
    private favoritesService: BoutiqueFavoritesService,
    private notificationsService: NotificationsService,
    private confirmDialogService: ConfirmDialogService,
    private categoriesSiteService: CategoriesSiteService,
    private categoriesCaisseService: CategoriesCaisseService,
    private documentsService: DocumentsService,
    private langueService: LangueService,
    private router: Router
  ) {}

  get notifNonLues(): number {
    return this.notifications.filter(n => !n.lu).length;
  }

  get photoUrl(): string {
    return photoUrl(this.currentUser?.photo);
  }

  ngOnInit(): void {
    this.updateMobile();
    this.categoriesSiteService.list().subscribe({
      next: res => (this.categoriesSite = res.categories),
      error: () => {}
    });
    this.categoriesCaisseService.list().subscribe({
      next: res => (this.categoriesCaisse = res.categories),
      error: () => {}
    });
    this.cartSub = this.cartService.items$.subscribe(() => {
      const nouveauCompte = this.cartService.count;
      if (nouveauCompte > this.cartCount) {
        this.cartBump = true;
        clearTimeout(this.bumpTimeout);
        this.bumpTimeout = setTimeout(() => this.cartBump = false, 500);
      }
      this.cartCount = nouveauCompte;
      this.cartTotal = formaterPrix(this.cartService.total);
    });
    this.favSub = this.favoritesService.items$.subscribe(items => {
      this.favorisCount = items.length;
    });
    this.authSub = this.authService.currentUser$.subscribe(user => {
      this.currentUser = user;
      // Les notifications sont un espace client (backend : requireUser) — un admin connecté
      // (qui parcourt aussi les pages publiques avec ce même header) reçoit systématiquement
      // un 403 sur cet appel, les notifications admin passant par un système séparé.
      if (user && user.role === 'user') {
        this.chargerNotifications();
        this.verifierDocumentsAutorises();
      } else {
        this.notifications = [];
        this.aDocumentsAutorises = false;
      }
    });
  }

  /** Vérifie côté serveur si le compte connecté a au moins une autorisation de photocopie
   *  (rattachement au client caisse par e-mail / téléphone). Pilote l'affichage du lien
   *  « Documents autorisés » du menu. Silencieux en cas d'échec (lien masqué). */
  private verifierDocumentsAutorises(): void {
    this.documentsService.documentsAutorises().subscribe({
      next: res => (this.aDocumentsAutorises = (res.documents || []).length > 0),
      error: () => (this.aDocumentsAutorises = false)
    });
  }

  private chargerNotifications(): void {
    this.notificationsService.list().subscribe({
      next: notifications => (this.notifications = notifications),
      error: () => {}
    });
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    this.scrolled = window.scrollY > 8;
  }

  ngOnDestroy(): void {
    this.cartSub?.unsubscribe();
    this.authSub?.unsubscribe();
    this.favSub?.unsubscribe();
    clearTimeout(this.bumpTimeout);
  }

  @HostListener('window:resize')
  updateMobile(): void {
    this.isMobile = window.innerWidth <= 1080;
    if (!this.isMobile) this.menuOpen = false;
    this.ajusterMenusDeroulants();
  }

  ngAfterViewInit(): void {
    this.ajusterMenusDeroulants();
  }

  /** Garde les méga-menus (.ubm2) dans le viewport : même masqués (visibility:hidden) ils restent
   *  dans le layout et élargissaient le document entre ~1300 et ~1500px. Le panneau est recalé
   *  horizontalement (margin-left) pour que ses bords restent à ≥16px de ceux de l'écran ; à
   *  l'ouverture il est donc complet et cliquable, sans masquer le débordement avec overflow. */
  ajusterMenusDeroulants(): void {
    setTimeout(() => {
      const vw = document.documentElement.clientWidth;
      const marge = 16;
      document.querySelectorAll<HTMLElement>('app-header .ubm2').forEach(m => {
        m.style.marginLeft = '0px';
        const r = m.getBoundingClientRect();
        let dx = 0;
        if (r.right > vw - marge) dx = vw - marge - r.right;
        if (r.left + dx < marge) dx = marge - r.left;
        m.style.marginLeft = dx ? `${Math.round(dx)}px` : '';
      });
    });
  }

  toggleMenu(): void {
    this.menuOpen = !this.menuOpen;
  }

  toggleSearch(): void {
    this.searchOpen = !this.searchOpen;
  }

  /** Valeur saisie dans la barre de recherche du header — distincte de
   *  boutique.component.ts#recherche : c'est le paramètre d'URL `q` qui fait le lien entre les
   *  deux (voir lancerRecherche), la Boutique reprend la saisie à l'arrivée sur la page. */
  rechercheHeader: string = '';

  lancerRecherche(): void {
    const q = this.rechercheHeader.trim();
    this.searchOpen = false;
    this.closeMenu();
    this.router.navigate(['/boutique'], q ? { queryParams: { q } } : {});
  }

  closeMenu(): void {
    this.menuOpen = false;
    this.mobileExpanded.clear();
  }

  /** Code de langue actif en majuscules (FR / EN / AR) — pour l'état actif du sélecteur. */
  get currentLang(): string {
    return this.langueService.courante.toUpperCase();
  }

  setLang(l: string): void {
    this.langueService.definir(l.toLowerCase() as CodeLangue);
  }

  // ── Notifications ──

  toggleNotifications(): void {
    this.notifOuvert = !this.notifOuvert;
    this.userMenuOuvert = false;
  }

  fermerNotifications(): void {
    this.notifOuvert = false;
  }

  marquerLue(notif: AppNotification, event: Event): void {
    event.stopPropagation();
    if (notif.lu) return;
    this.notificationsService.markRead(notif._id).subscribe({
      next: () => (notif.lu = true),
      error: () => {}
    });
  }

  toutMarquerLu(): void {
    this.notificationsService.markAllRead().subscribe({
      next: () => this.notifications.forEach(n => (n.lu = true)),
      error: () => {}
    });
  }

  // ── Menu utilisateur ──

  toggleUserMenu(): void {
    this.userMenuOuvert = !this.userMenuOuvert;
    this.notifOuvert = false;
  }

  fermerUserMenu(): void {
    this.userMenuOuvert = false;
  }

  goToEspace(): void {
    this.closeMenu();
    this.fermerUserMenu();
    this.router.navigate([this.authService.espaceUrl]);
  }

  goToProfil(): void {
    this.closeMenu();
    this.fermerUserMenu();
    this.router.navigate(['/user/profil']);
  }

  async logout(): Promise<void> {
    this.closeMenu();
    this.fermerUserMenu();
    const confirme = await this.confirmDialogService.confirmer({
      titre: 'Déconnexion',
      message: 'Voulez-vous vraiment vous déconnecter ?',
      icone: 'fa-right-from-bracket',
      labelConfirmer: 'Se déconnecter'
    });
    if (!confirme) return;
    this.authService.logout();
    this.router.navigate(['/']);
  }

  /**
   * Sur la page Boutique, l'icône panier bascule le panneau latéral (drawer) déjà présent
   * sur cette page. Sur les autres pages, elle conserve le comportement existant :
   * navigation vers la page /panier.
   */
  onCartClick(event: Event): void {
    event.preventDefault();
    this.closeMenu();
    if (this.router.url.startsWith('/boutique')) {
      this.cartService.togglePanier();
    } else {
      this.router.navigate(['/panier']);
    }
  }
}
