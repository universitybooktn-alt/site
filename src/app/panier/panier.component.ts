import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { CartService, PanierItem, TypePanier } from '../services/cart.service';
import { AuthService } from '../services/auth.service';
import { UserService } from '../services/user.service';
import { OrdersService } from '../services/orders.service';
import { PaymentsService } from '../services/payments.service';
import { AvisService } from '../services/avis.service';
import { MesAchatsService, CarteFidelite } from '../services/mes-achats.service';
import { GOUVERNORATS_TUNISIE, delegationsPourGouvernorat } from '../shared/tunisie-geo.data';
import { dateAcces } from '../shared/acces-numerique.util';
import { COMPTE_BANCAIRE } from '../shared/compte-bancaire';
import { formaterPrix } from '../shared/prix.util';
import { CGV_VERSION, DELAI_LIVRAISON, FRAIS_LIVRAISON_DOMICILE } from '../config/entreprise.config';

type MoyenPaiement = 'livraison' | 'carte' | 'flouci' | 'virement' | 'avis' | 'points';
/** Étapes du wizard de commande — la 3ᵉ étape (confirmation) réutilise l'écran existant
 *  piloté par `orderConfirmed`, elle n'a pas besoin d'une valeur dédiée ici. */
type EtapeCheckout = 'livraison' | 'paiement';

/** Lettres (accents compris), espaces, apostrophes et tirets — pour prénom/nom/titulaire carte. */
const NOM_PATTERN = /^[A-Za-zÀ-ÖØ-öø-ÿ' -]+$/;

/** Même seuil que backend/controllers/avis.controller.js#LONGUEUR_MIN_AVIS — validé aussi côté
 *  client pour ne pas laisser saisir un avis que le serveur refusera de toute façon. */
const LONGUEUR_MIN_AVIS = 15;

@Component({
  selector: 'app-panier',
  templateUrl: './panier.component.html',
  styleUrls: ['./panier.component.css']
})
export class PanierComponent implements OnInit, OnDestroy {

  items: PanierItem[] = [];
  private cartSub!: Subscription;
  private formSubs: Subscription[] = [];

  readonly gouvernorats: string[] = GOUVERNORATS_TUNISIE.map(g => g.nom);
  delegations: string[] = [];

  isCheckoutOpen     = false;
  orderSubmitted     = false;
  orderConfirmed     = false;
  chargementCommande = false;
  erreurCommande      = '';
  montantCommande    = 0;
  /** Points fidélité que rapporterait le panier — estimé à l'étape Paiement (avant validation). */
  pointsEstimes      = 0;
  /** Points réellement crédités sur la carte fidélité du client (renvoyés par le serveur après
   *  l'enregistrement) — affichés sur l'écran de confirmation. */
  pointsGagnes       = 0;
  /** Capturé avant le vidage du panier : affiche un raccourci « Mes documents » si pertinent. */
  derniereCommandeContientDocuments = false;
  derniereCommandeNumerique = false;
  /** Capturé avant le vidage du panier : affiché sur l'écran de confirmation pour un achat sans compte. */
  derniereCommandeEmail = '';

  checkoutForm!: FormGroup;

  /** Paiement en ligne (Konnect) : redirection en cours vers la page de paiement hébergée —
   *  distinct de `chargementCommande` (paiement à la livraison, enregistrement direct). */
  redirectionKonnectEnCours = false;
  /** Nom de la passerelle vers laquelle on redirige (texte du bouton pendant la redirection). */
  passerelleRedirection: 'Konnect' | 'Flouci' = 'Konnect';
  /** Flouci configuré côté serveur (voir GET /api/payments/methodes) — sinon l'option est masquée. */
  flouciDisponible = false;

  /** Déblocage par avis (voir initierAvisDeblocage) : commande envoyée mais en attente de
   *  validation admin — l'écran de confirmation affiche un message différent d'un achat réglé. */
  avisEnAttenteValidation = false;

  // ── Wizard de commande (Livraison → Paiement → Confirmation) ──
  etapeCheckout: EtapeCheckout = 'livraison';
  /** Champs du formulaire unique (checkoutForm, inchangé) validés avant de passer à l'étape Paiement. */
  private readonly champsEtapeLivraison = [
    'prenom', 'nom', 'email', 'telephone', 'telephoneSecondaire',
    'typeLivraison', 'gouvernorat', 'delegation'
  ];

  // ── Carte "Gagnez du temps" : création de compte / connexion sociale au-dessus du formulaire ──
  compteCardMasquee = false;
  afficherFormulaireCompte = false;
  compteForm!: FormGroup;
  compteSubmitted = false;
  compteChargement = false;
  compteErreur = '';
  oauthChargement: 'google' | 'facebook' | null = null;
  oauthErreur = '';

  constructor(
    private fb: FormBuilder,
    private cartService: CartService,
    private authService: AuthService,
    private userService: UserService,
    private ordersService: OrdersService,
    private paymentsService: PaymentsService,
    private avisService: AvisService,
    private mesAchatsService: MesAchatsService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.paymentsService.methodes().subscribe({
      next: m => {
        this.flouciDisponible = !!m.flouci;
        // Tunnel déjà ouvert (lien ?checkout=1) avec un document payant : bascule sur Flouci
        // plutôt que de laisser présélectionné le paiement Konnect, désactivé.
        if (this.flouciDisponible && this.isCheckoutOpen && this.moyenPaiement === 'carte') {
          this.checkoutForm.get('moyenPaiement')?.setValue('flouci');
        }
      },
      error: () => { this.flouciDisponible = false; }
    });
    this.cartSub = this.cartService.items$.subscribe(items => {
      this.items = items;
      this.chargerRemiseCarte();
    });

    this.checkoutForm = this.fb.group({
      /* ── Coordonnées ── */
      prenom:              ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50), Validators.pattern(NOM_PATTERN)]],
      nom:                 ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50), Validators.pattern(NOM_PATTERN)]],
      email:                ['', [Validators.email, Validators.maxLength(100)]],
      telephone:           ['', [Validators.required, Validators.pattern(/^[0-9]{8}$/)]],
      telephoneSecondaire: ['', [Validators.pattern(/^[0-9]{8}$/)]],
      /* ── Adresse ── */
      gouvernorat:   ['', Validators.required],
      delegation:    ['', Validators.required],
      adresseDetaillee: ['', Validators.maxLength(200)],
      /* ── Options ── */
      typeLivraison: ['domicile', Validators.required],
      moyenPaiement: ['livraison', Validators.required],
      // Acceptation des CGV : jamais cochée d'avance, sans rapport avec un consentement marketing.
      cgvAcceptees: [false],
      commentaire:   ['', Validators.maxLength(500)],
      /* ── Déblocage par avis (voir moyenPaiement === 'avis') ── */
      avisTexte:     ['', [Validators.minLength(LONGUEUR_MIN_AVIS), Validators.maxLength(1000)]],
      avisNote:      [5, [Validators.required, Validators.min(1), Validators.max(5)]],
    });

    this.compteForm = this.fb.group({
      prenom:       ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50), Validators.pattern(NOM_PATTERN)]],
      nom:          ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50), Validators.pattern(NOM_PATTERN)]],
      email:        ['', [Validators.required, Validators.email, Validators.maxLength(100)]],
      telephone:    ['', [Validators.required, Validators.pattern(/^[0-9]{8}$/)]],
      motDePasse:   ['', [Validators.required, Validators.minLength(6), Validators.maxLength(50)]],
      confirmation: ['', [Validators.required]],
      majeur:       [false, [Validators.requiredTrue]],
    }, { validators: this.motsDePasseIdentiquesValidator });

    this.formSubs.push(
      this.checkoutForm.get('typeLivraison')!.valueChanges.subscribe(val => this.majValidateursAdresse(val))
    );
    this.formSubs.push(
      this.checkoutForm.get('moyenPaiement')!.valueChanges.subscribe(val => {
        this.majValidateursAvis(val);
        if (val === 'points') this.chargerCarteFidelite();
      })
    );
    this.formSubs.push(
      this.checkoutForm.get('gouvernorat')!.valueChanges.subscribe(gouvernorat => {
        this.delegations = delegationsPourGouvernorat(gouvernorat);
        const ctrl = this.checkoutForm.get('delegation')!;
        if (!this.delegations.includes(ctrl.value)) {
          ctrl.setValue('', { emitEvent: false });
        }
      })
    );

    // Permet au panier latéral de la Boutique de renvoyer directement vers le paiement
    // via un lien "Commander" (/panier?checkout=1), sans dupliquer le formulaire de commande.
    if (this.route.snapshot.queryParamMap.get('checkout') && this.cartService.items.length > 0) {
      this.openCheckout();
      // Retour de la connexion lancée depuis le panneau « Points fidélité » : on reprend
      // directement à l'étape Paiement avec ce mode sélectionné si la livraison est déjà valide.
      if (this.route.snapshot.queryParamMap.get('paiement') === 'points' && this.estConnecte) {
        this.checkoutForm.get('moyenPaiement')!.setValue('points');
        if (this.champsEtapeLivraison.every(c => this.checkoutForm.get(c)?.valid)) this.etapeCheckout = 'paiement';
      }
    }
  }

  ngOnDestroy(): void {
    this.cartSub?.unsubscribe();
    this.remiseCarteSub?.unsubscribe();
    this.formSubs.forEach(s => s.unsubscribe());
    document.body.classList.remove('ub-no-scroll');
  }

  get estConnecte(): boolean {
    return this.authService.isConnecte;
  }

  /* ── Panier ────────────────────────────────────────────────── */

  readonly FRAIS_LIVRAISON = FRAIS_LIVRAISON_DOMICILE;
  readonly delaiLivraison = DELAI_LIVRAISON;

  get sousTotal(): number {
    return this.items.reduce((acc, i) => acc + i.prix * i.quantite, 0);
  }

  /** Aucune logique de remise dans l'application : toujours 0, exposé pour l'affichage du résumé. */
  /** Remise carte fidélité calculée par le serveur (voir chargerRemiseCarte) — 0 sans compte
   *  connecté porteur d'une carte, ou si aucun produit du panier n'en bénéficie. */
  get remise(): number {
    return this.remiseCarteMontant;
  }

  get nombreArticles(): number {
    return this.items.reduce((acc, i) => acc + i.quantite, 0);
  }

  get fraisLivraison(): number {
    if (!this.commandeContientFournitures) return 0;
    return this.checkoutForm?.get('typeLivraison')?.value === 'retrait' ? 0 : this.FRAIS_LIVRAISON;
  }

  get total(): number { return Math.max(0, Math.round((this.sousTotal + this.fraisLivraison - this.remise) * 1000) / 1000); }

  /** Une adresse de livraison n'a de sens que si le panier contient au moins une fourniture scolaire. */
  get commandeContientFournitures(): boolean {
    return this.items.some(i => !i.estDocument);
  }

  /** Un document dans le panier est TOUJOURS payant : un document gratuit ne passe jamais par le
   *  panier (téléchargement immédiat, voir produit-detail.component.ts#telechargerGratuitement).
   *  Le paiement à la livraison n'a donc pas de sens ici — voir orders.controller.js#create,
   *  qui refuse désormais ce cas côté serveur (aucun argent réel n'était encaissé avant ce garde-fou). */
  get commandeContientDocumentPayant(): boolean {
    return this.items.some(i => i.estDocument);
  }

  /** Déblocage par avis (voir avisService.initierAvis) : réservé à un panier ne contenant qu'UN
   *  SEUL document payant — même restriction que backend/controllers/avis.controller.js#initierAvis. */
  get deblocageParAvisPossible(): boolean {
    return this.items.length === 1 && !!this.items[0].estDocument && !this.items[0].lectureSeule;
  }

  /** Une version numérique se lit depuis le compte : connexion obligatoire pour la commander. */
  readonly dateAcces = dateAcces;

  get connexionRequise(): boolean {
    return !this.estConnecte && this.items.some(i => i.lectureSeule);
  }

  seConnecterPourCommander(page: 'login' | 'register'): void {
    this.closeCheckout();
    this.router.navigate([`/${page}`], { queryParams: { returnUrl: '/panier?checkout=1' } });
  }

  /** Une commande sans compte contenant un document numérique n'a aucun autre moyen de le
   * recevoir que par e-mail (aucun compte créé, donc pas d'espace « Mes Documents ») — l'e-mail
   * n'est donc obligatoire que dans ce cas précis, jamais pour une commande 100% fournitures. */
  get emailRequisPourCommande(): boolean {
    return !this.estConnecte && this.items.some(i => i.estDocument);
  }

  formatPrix(v: number): string {
    return formaterPrix(v);
  }

  reference(item: PanierItem): string {
    return 'REF-' + String(item.id).padStart(4, '0');
  }

  trackById(_index: number, item: PanierItem): number {
    return item.id;
  }

  incrementer(item: PanierItem): void {
    this.cartService.incrementer(item.id, item.variante);
  }

  decrementer(item: PanierItem): void {
    this.cartService.decrementer(item.id, item.variante);
  }

  supprimer(item: PanierItem): void {
    this.cartService.supprimer(item.id, item.variante);
  }

  /* ── Modal checkout ────────────────────────────────────────── */

  /** Papier et numérique à la fois (ancien panier, commande reprise) : à départager d'abord. */
  get panierMelange(): boolean {
    return this.cartService.estMelange;
  }

  nombreDeType(type: TypePanier): number {
    return this.cartService.nombreDeType(type);
  }

  garder(type: TypePanier): void {
    this.cartService.garder(type);
  }

  openCheckout(): void {
    if (this.panierMelange) return;
    this.isCheckoutOpen     = true;
    this.orderSubmitted     = false;
    this.orderConfirmed     = false;
    this.erreurCommande     = '';
    this.redirectionKonnectEnCours = false;
    this.avisEnAttenteValidation = false;
    this.delegations        = [];
    this.pointsGagnes       = 0;
    this.pointsUtilisesCommande = 0;
    this.montantPointsCommande = 0;
    this.resteLivraisonCommande = 0;
    this.virementCommande = null;
    this.ribCopie = false;
    this.carteFidelite      = null;
    this.carteFideliteChargee = false;
    this.chargerEstimationPoints();
    this.chargerRemiseCarte();
    // Un panier contenant un document payant ne peut jamais être réglé à la livraison (voir
    // commandeContientDocumentPayant) — Konnect reste le mode par défaut le plus naturel dans ce
    // cas, "avis" restant un choix explicite du client plutôt qu'une valeur pré-sélectionnée.
    const moyenPaiementDefaut: MoyenPaiement = this.commandeContientDocumentPayant
      ? (this.flouciDisponible ? 'flouci' : 'carte')
      : 'livraison';
    this.checkoutForm.reset({ typeLivraison: 'domicile', moyenPaiement: moyenPaiementDefaut, avisNote: 5, cgvAcceptees: false });
    this.erreurCgv = false;
    this.majValidateursAvis(moyenPaiementDefaut);

    // Wizard + carte "Gagnez du temps" : repartent toujours de l'étape Livraison à
    // l'ouverture (la carte reste masquée si l'utilisateur est déjà connecté).
    this.etapeCheckout = 'livraison';
    this.compteCardMasquee = false;
    this.afficherFormulaireCompte = false;
    this.compteSubmitted = false;
    this.compteErreur = '';
    this.oauthErreur = '';
    this.oauthChargement = null;
    this.compteForm.reset();

    // E-mail obligatoire uniquement pour un achat sans compte contenant un document numérique
    // (seul moyen de le recevoir sans compte créé — voir orders.controller.js#create) ; optionnel
    // pour une commande 100% fournitures scolaires, le téléphone suffisant pour la livraison.
    const emailCtrl = this.checkoutForm.get('email')!;
    emailCtrl.setValidators(this.emailRequisPourCommande ? [Validators.required, Validators.email] : [Validators.email]);
    emailCtrl.updateValueAndValidity({ emitEvent: false });

    if (this.estConnecte) {
      this.preremplirDepuisCompte();
    }

    document.body.classList.add('ub-no-scroll');
  }

  /** Découpe un nom complet ("Prénom Nom" / "Prénom composé Nom") en { prenom, nom } quand le
   *  prénom n'est pas renseigné séparément — dernier mot = nom, le reste = prénom. Un seul mot
   *  reste dans `nom`. */
  private separerNom(prenom: string, nom: string): { prenom: string; nom: string } {
    if (prenom.trim()) return { prenom: prenom.trim(), nom: nom.trim() };
    const mots = nom.trim().split(/\s+/).filter(Boolean);
    if (mots.length < 2) return { prenom: '', nom: nom.trim() };
    return { prenom: mots.slice(0, -1).join(' '), nom: mots[mots.length - 1] };
  }

  private preremplirDepuisCompte(): void {
    const utilisateur = this.authService.currentUser;
    if (!utilisateur) return;

    const initial = this.separerNom(utilisateur.prenom || '', utilisateur.nom || '');
    this.checkoutForm.patchValue({
      prenom: initial.prenom,
      nom: initial.nom,
      email: utilisateur.email || '',
      telephone: utilisateur.telephone || ''
    });

    // Profil complet (source autoritaire : `prenom`/`nom` séparés, tél. secondaire) — le
    // `currentUser` du JWT n'a souvent qu'un `nom` sans `prenom`.
    this.userService.getProfile().subscribe({
      next: profil => {
        const p = this.separerNom(profil.prenom || '', profil.nom || '');
        this.checkoutForm.patchValue({
          prenom: p.prenom || this.checkoutForm.get('prenom')?.value || '',
          nom: p.nom || this.checkoutForm.get('nom')?.value || '',
          email: profil.email || this.checkoutForm.get('email')?.value || '',
          telephone: profil.telephone || this.checkoutForm.get('telephone')?.value || '',
          telephoneSecondaire: profil.telephoneSecondaire || ''
        });
        this.avancerSiNumeriqueSeul();
      },
      // Profil indisponible : on garde le pré-remplissage minimal ci-dessus.
      error: () => this.avancerSiNumeriqueSeul()
    });

    this.userService.getAdresses().subscribe({
      next: adresses => {
        const adresseParDefaut = adresses.find(a => a.parDefaut) || adresses[0];
        if (!adresseParDefaut) return;

        if (adresseParDefaut.gouvernorat) {
          this.delegations = delegationsPourGouvernorat(adresseParDefaut.gouvernorat);
        }
        const detail = [adresseParDefaut.ligne1, adresseParDefaut.ligne2, adresseParDefaut.ville, adresseParDefaut.codePostal]
          .map(v => (v || '').trim()).filter(Boolean).join(', ');
        this.checkoutForm.patchValue({
          gouvernorat: adresseParDefaut.gouvernorat || '',
          delegation: adresseParDefaut.delegation || '',
          adresseDetaillee: detail
        });
      }
    });
  }

  closeCheckout(): void {
    this.isCheckoutOpen = false;
    document.body.classList.remove('ub-no-scroll');
  }

  /** Items de commande envoyés au serveur (mêmes champs pour l'estimation de points et la création). */
  private itemsPayload() {
    return this.items.map(i => ({
      titre: i.titre, prix: i.prix, quantite: i.quantite, image: i.icone,
      estDocument: i.estDocument, produitId: i.produitId, categorie: i.categorie,
      type: i.type, auteur: i.auteur, variante: i.variante
    }));
  }

  /** Interroge le serveur (source de vérité : pointFidelite des fiches ProduitCaisse) pour savoir
   *  combien de points le panier rapportera. Best-effort : un échec laisse simplement 0. */
  private chargerEstimationPoints(): void {
    if (this.items.length === 0) { this.pointsEstimes = 0; return; }
    this.ordersService.estimationPoints(this.itemsPayload()).subscribe({
      next: res => (this.pointsEstimes = res.points || 0),
      error: () => (this.pointsEstimes = 0)
    });
  }

  // ── Remise carte fidélité (produits avec remiseCarteFidelite, client connecté porteur d'une carte) ──
  remiseCarteMontant = 0;
  /** Le panier contient des produits remisés pour les porteurs de carte (même sans compte). */
  remiseCarteDisponible = false;
  /** Le client connecté a bien une carte fidélité (la remise est donc appliquée). */
  remiseCarteAppliquee = false;
  private remiseCarteSub?: Subscription;
  /** % de remise carte par produit du panier (renvoyé par le serveur avec l'estimation). */
  private remiseCartePct = new Map<number, number>();

  /** % de remise carte de cette ligne (0 si le produit n'en a pas). */
  pctCarte(item: PanierItem): number {
    return item.estDocument || item.produitId == null ? 0 : (this.remiseCartePct.get(item.produitId) || 0);
  }

  /** Total de la ligne après remise carte — même arrondi que le serveur (remiseCarteFidelite.service.js). */
  totalLigneRemise(item: PanierItem): number {
    const brut = item.prix * item.quantite;
    return Math.round(brut * (1 - this.pctCarte(item) / 100) * 1000) / 1000;
  }

  /** Source de vérité côté serveur (orders.controller.js#estimationRemiseCarte) — même calcul
   *  que celui appliqué au total de la commande. Best-effort : un échec laisse 0. */
  private chargerRemiseCarte(): void {
    this.remiseCarteSub?.unsubscribe();
    if (this.items.length === 0) {
      this.remiseCarteMontant = 0; this.remiseCarteDisponible = false; this.remiseCarteAppliquee = false;
      this.remiseCartePct = new Map();
      return;
    }
    this.remiseCarteSub = this.ordersService.estimationRemiseCarte(this.itemsPayload()).subscribe({
      next: res => {
        this.remiseCarteMontant = res.montant || 0;
        this.remiseCartePct = new Map((res.lignes || []).map(l => [l.produitId, l.pourcentage] as [number, number]));
        this.remiseCarteDisponible = (res.lignes || []).length > 0;
        this.remiseCarteAppliquee = !!res.carte && this.remiseCarteMontant > 0;
      },
      error: () => { this.remiseCarteMontant = 0; this.remiseCarteAppliquee = false; }
    });
  }

  /* ── Carte "Gagnez du temps" : compte / connexion sociale ──────────────────── */

  toggleFormulaireCompte(): void {
    this.afficherFormulaireCompte = !this.afficherFormulaireCompte;
    this.compteErreur = '';
  }

  /** Ignorer la carte et continuer en tant qu'invité (le formulaire de livraison reste
   *  utilisable normalement, aucune fonctionnalité existante n'est retirée). */
  continuerInvite(): void {
    this.compteCardMasquee = true;
  }

  /** L'utilisateur a déjà un compte : direction /login, puis retour sur /panier avec le
   *  tunnel de commande rouvert (`returnUrl` honoré par LoginComponent). */
  seConnecter(): void {
    this.router.navigate(['/login'], { queryParams: { returnUrl: '/panier?checkout=1' } });
  }

  private motsDePasseIdentiquesValidator(group: AbstractControl): ValidationErrors | null {
    const motDePasse = group.get('motDePasse')?.value;
    const confirmation = group.get('confirmation')?.value;
    return motDePasse && confirmation && motDePasse !== confirmation ? { mismatch: true } : null;
  }

  compteFieldInvalid(name: string): boolean {
    const ctrl = this.compteForm.get(name);
    return !!(ctrl && ctrl.invalid && (ctrl.touched || this.compteSubmitted));
  }

  compteFieldError(name: string): string {
    const ctrl = this.compteForm.get(name);
    if (!ctrl?.errors) return '';
    if (ctrl.errors['required'])  return 'Ce champ est obligatoire.';
    if (ctrl.errors['email'])     return 'Adresse e-mail invalide.';
    if (ctrl.errors['minlength']) return `Minimum ${ctrl.errors['minlength'].requiredLength} caractères requis.`;
    if (ctrl.errors['maxlength']) return `Maximum ${ctrl.errors['maxlength'].requiredLength} caractères autorisés.`;
    if (ctrl.errors['pattern']) {
      const msgs: Record<string, string> = {
        prenom: 'Seules les lettres sont autorisées.',
        nom: 'Seules les lettres sont autorisées.',
        telephone: 'Numéro à 8 chiffres requis (ex : 22 345 678).',
      };
      return msgs[name] ?? 'Format invalide.';
    }
    return '';
  }

  get motsDePasseDifferents(): boolean {
    return !!this.compteForm?.errors?.['mismatch'] && !!this.compteForm.get('confirmation')?.touched;
  }

  /** Crée le compte, connecte automatiquement l'utilisateur (AuthService.register stocke déjà
   *  le token/l'utilisateur) puis pré-remplit le formulaire de livraison avec ses informations. */
  creerCompte(): void {
    this.compteSubmitted = true;
    this.compteErreur = '';
    if (this.compteForm.invalid) return;

    const v = this.compteForm.value;
    this.compteChargement = true;
    this.authService.register({
      nom: v.nom,
      prenom: v.prenom,
      email: v.email,
      telephone: v.telephone,
      motDePasse: v.motDePasse,
      majeur: v.majeur === true
    }).subscribe({
      next: () => {
        this.compteChargement = false;
        this.afficherFormulaireCompte = false;
        this.preremplirDepuisCompte();
      },
      error: (err: HttpErrorResponse) => {
        this.compteChargement = false;
        this.compteErreur = err.error?.message || 'Une erreur est survenue lors de la création du compte.';
      }
    });
  }

  /**
   * Le vrai widget Google (Identity Services, voir app/login/login.component.ts#initGoogle)
   * exige son propre bouton rendu par Google — impossible à obtenir depuis ce bouton personnalisé
   * (ck-btn-compte--google) sans perdre son style ici. Redirige vers la page de connexion, qui
   * porte l'intégration réelle, plutôt que de dupliquer le rendu du widget dans ce panneau de
   * checkout invité.
   */
  connexionGoogle(): void {
    this.oauthErreur = '';
    this.router.navigate(['/login'], { queryParams: { returnUrl: '/panier' } });
  }

  connexionFacebook(): void {
    this.oauthErreur = '';
    this.oauthChargement = 'facebook';
    this.authService.loginWithFacebook().subscribe({
      next: () => {
        this.oauthChargement = null;
        this.preremplirDepuisCompte();
      },
      error: (err: HttpErrorResponse) => {
        this.oauthChargement = null;
        this.oauthErreur = err.error?.message || 'Connexion avec Facebook indisponible pour le moment.';
      }
    });
  }

  /* ── Wizard : étape Livraison → étape Paiement ──────────────────────────────
     Le formulaire réactif (checkoutForm) reste unique et inchangé : on ne fait que
     valider un sous-ensemble de ses champs avant de révéler l'étape suivante — les
     valeurs saisies ne sont jamais perdues, et la soumission finale (onSubmitOrder)
     revalide de toute façon l'ensemble du formulaire. */

  /** Rien à livrer et coordonnées déjà connues : le client arrive directement au paiement. */
  private avancerSiNumeriqueSeul(): void {
    if (!this.isCheckoutOpen || this.etapeCheckout !== 'livraison' || this.orderConfirmed) return;
    if (!this.estConnecte || !this.items.some(i => i.lectureSeule) || this.commandeContientFournitures) return;
    if (this.champsEtapeLivraison.every(c => !this.checkoutForm.get(c)?.invalid)) this.validerEtapeLivraison();
  }

  validerEtapeLivraison(): void {
    let toutValide = true;
    for (const nom of this.champsEtapeLivraison) {
      const ctrl = this.checkoutForm.get(nom);
      if (ctrl && ctrl.invalid) {
        ctrl.markAsTouched();
        toutValide = false;
      }
    }
    if (!toutValide) {
      this.orderSubmitted = true;
      const el = document.querySelector('.ck-input.is-invalid, select.is-invalid');
      if (el) (el as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    this.etapeCheckout = 'paiement';
    this.chargerEstimationPoints();
    this.chargerRemiseCarte();
    document.querySelector('.ck-body')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  etapePrecedente(): void {
    this.etapeCheckout = 'livraison';
    document.querySelector('.ck-body')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isCheckoutOpen && !this.orderConfirmed) this.closeCheckout();
  }

  /* ── Mode de livraison : adresse obligatoire seulement à domicile ───── */

  private majValidateursAdresse(typeLivraison: string): void {
    // Aucune adresse requise pour un panier 100 % documents numériques (rien à livrer),
    // ni pour un retrait en magasin.
    const adresseRequise = typeLivraison !== 'retrait' && this.commandeContientFournitures;
    const champsAdresse: [string, ValidatorFn[]][] = [
      ['gouvernorat', [Validators.required]],
      ['delegation', [Validators.required]],
    ];
    for (const [nom, validateurs] of champsAdresse) {
      const ctrl = this.checkoutForm.get(nom);
      if (!ctrl) continue;
      ctrl.setValidators(adresseRequise ? validateurs : []);
      ctrl.updateValueAndValidity({ emitEvent: false });
    }
  }

  /* ── Mode de paiement ─────────────────────────────────────────────── */

  get moyenPaiement(): MoyenPaiement {
    return this.checkoutForm?.get('moyenPaiement')?.value || 'livraison';
  }

  get moyenPaiementLabel(): string {
    const labels: Record<MoyenPaiement, string> = {
      livraison: 'Paiement à la livraison',
      carte: 'Paiement en ligne (Konnect)',
      flouci: 'Paiement en ligne (Flouci)',
      virement: 'Virement / versement bancaire',
      avis: 'Déblocage par avis (en attente de validation)',
      points: this.carteFidelite && !this.pointsCouvrentTout ? 'Points fidélité + Paiement à la livraison' : 'Points fidélité',
    };
    return labels[this.moyenPaiement];
  }

  /** Avis obligatoire (longueur minimale) uniquement quand ce mode est sélectionné — comme
   *  `email` pour `emailRequisPourCommande` (voir openCheckout). */
  private majValidateursAvis(moyenPaiement: string): void {
    const ctrl = this.checkoutForm.get('avisTexte');
    if (!ctrl) return;
    ctrl.setValidators(
      moyenPaiement === 'avis'
        ? [Validators.required, Validators.minLength(LONGUEUR_MIN_AVIS), Validators.maxLength(1000)]
        : [Validators.minLength(LONGUEUR_MIN_AVIS), Validators.maxLength(1000)]
    );
    ctrl.updateValueAndValidity({ emitEvent: false });
  }

  /* ── Virement / versement bancaire ────────────────────────────────── */

  readonly compteBancaire = COMPTE_BANCAIRE;
  ribCopie = false;
  /** Commande enregistrée par virement : de quoi payer, affiché sur l'écran de confirmation. */
  virementCommande: { numero: string; montant: number; fraisLivraison: number } | null = null;

  /** Les articles sont versés sur le compte ; les frais de livraison se règlent au livreur. */
  get montantAVirer(): number {
    return Math.max(0, Math.round((this.total - this.fraisLivraison) * 1000) / 1000);
  }

  copierRib(): void {
    navigator.clipboard?.writeText(this.compteBancaire.rib).then(() => (this.ribCopie = true), () => {});
  }

  /** Raccourci « Mes documents » après commande : seulement si le client peut déjà les y lire. */
  get documentsDisponibles(): boolean {
    return this.estConnecte && this.derniereCommandeContientDocuments
      && !this.avisEnAttenteValidation && !this.virementCommande;
  }

  /* ── Paiement en points fidélité ──────────────────────────────────── */

  /** Carte fidélité du compte connecté (points + valeur en DT) — chargée quand le mode « Points
   *  fidélité » est choisi. null = pas encore chargée, ou aucune carte rattachée au compte. */
  carteFidelite: CarteFidelite | null = null;
  chargementCarteFidelite = false;
  carteFideliteChargee = false;
  /** Points débités par le serveur — affichés sur l'écran de confirmation. */
  pointsUtilisesCommande = 0;
  /** Montant réglé en points / reste payé à la livraison (paiement partiel) — écran de confirmation. */
  montantPointsCommande = 0;
  resteLivraisonCommande = 0;

  chargerCarteFidelite(): void {
    if (!this.estConnecte || this.chargementCarteFidelite) return;
    this.chargementCarteFidelite = true;
    this.mesAchatsService.maCarteFidelite().subscribe({
      next: res => {
        this.carteFidelite = res.carte;
        this.chargementCarteFidelite = false;
        this.carteFideliteChargee = true;
      },
      error: () => {
        this.carteFidelite = null;
        this.chargementCarteFidelite = false;
        this.carteFideliteChargee = true;
      }
    });
  }

  /** Points nécessaires pour régler le total TTC (livraison comprise) — même calcul que le
   *  serveur (orders.controller.js#payerCommandeEnPoints : arrondi au point supérieur). */
  get pointsRequis(): number {
    const taux = this.carteFidelite?.tauxPoint || 0;
    return taux > 0 ? Math.ceil(Math.round(this.total * 1000) / 1000 / taux) : 0;
  }

  /** Points réellement débités : tous ceux nécessaires, ou tout le solde s'il ne suffit pas
   *  (le reste est alors payé à la livraison) — même calcul que payerCommandeEnPoints côté serveur. */
  get pointsUtilisables(): number {
    return Math.min(this.pointsRequis, this.carteFidelite?.points || 0);
  }

  /** Montant (DT) couvert par les points utilisés — plafonné au total. */
  get montantPayeEnPoints(): number {
    const taux = this.carteFidelite?.tauxPoint || 0;
    return Math.min(this.total, Math.round(this.pointsUtilisables * taux * 1000) / 1000);
  }

  /** Reste à payer à la livraison quand les points ne couvrent pas tout le total. */
  get resteALivraison(): number {
    return Math.max(0, Math.round((this.total - this.montantPayeEnPoints) * 1000) / 1000);
  }

  /** Les points couvrent tout le total. */
  get pointsCouvrentTout(): boolean {
    return this.resteALivraison === 0;
  }

  /** Un reste à la livraison est impossible pour un document payant (rien n'est livré). */
  get paiementPointsPossible(): boolean {
    return this.estConnecte && !!this.carteFidelite && this.pointsRequis > 0
      && this.carteFidelite.points > 0
      && (this.pointsCouvrentTout || !this.commandeContientDocumentPayant);
  }

  /** Connexion / création de compte depuis le panneau « Points fidélité » : retour direct au
   *  tunnel de commande une fois connecté (returnUrl honoré par LoginComponent / RegisterComponent). */
  seConnecterPourPoints(): void {
    this.router.navigate(['/login'], { queryParams: { returnUrl: '/panier?checkout=1&paiement=points' } });
  }

  creerComptePourPoints(): void {
    this.router.navigate(['/register'], { queryParams: { returnUrl: '/panier?checkout=1&paiement=points' } });
  }

  /* ── Helpers de validation ─────────────────────────────────── */

  fieldInvalid(name: string): boolean {
    const ctrl = this.checkoutForm.get(name);
    return !!(ctrl && ctrl.invalid && (ctrl.touched || this.orderSubmitted));
  }

  getFieldError(name: string): string {
    const ctrl = this.checkoutForm.get(name);
    if (!ctrl?.errors) return '';
    if (ctrl.errors['required'])  return 'Ce champ est obligatoire.';
    if (ctrl.errors['email'])     return 'Adresse e-mail invalide.';
    if (ctrl.errors['minlength']) return `Minimum ${ctrl.errors['minlength'].requiredLength} caractères requis.`;
    if (ctrl.errors['maxlength']) return `Maximum ${ctrl.errors['maxlength'].requiredLength} caractères autorisés.`;
    if (ctrl.errors['pattern']) {
      const msgs: Record<string, string> = {
        prenom: 'Seules les lettres sont autorisées.',
        nom: 'Seules les lettres sont autorisées.',
        telephone: 'Numéro à 8 chiffres requis (ex : 22 345 678).',
        telephoneSecondaire: 'Numéro à 8 chiffres requis (ex : 22 345 678).',
      };
      return msgs[name] ?? 'Format invalide.';
    }
    return '';
  }

  /** Empêche la saisie de caractères hors du motif autorisé (ex : lettres seules, chiffres
   *  seuls) directement au clavier/collage, en plus de la validation du FormControl. */
  private filtrerCaracteres(control: AbstractControl | null, event: Event, interdits: RegExp): void {
    const input = event.target as HTMLInputElement;
    const filtre = input.value.replace(interdits, '');
    if (filtre !== input.value) {
      input.value = filtre;
    }
    control?.setValue(filtre);
  }

  /** À utiliser sur les champs nom/prénom/titulaire carte : lettres, espaces, apostrophes, tirets. */
  filtrerLettres(event: Event, form: FormGroup, controlName: string): void {
    this.filtrerCaracteres(form.get(controlName), event, /[^A-Za-zÀ-ÖØ-öø-ÿ' -]/g);
  }

  /** À utiliser sur les champs téléphone : chiffres uniquement. */
  filtrerChiffres(event: Event, form: FormGroup, controlName: string): void {
    this.filtrerCaracteres(form.get(controlName), event, /\D/g);
  }

  /* ── Soumission ────────────────────────────────────────────── */

  /** Tentative de validation sans acceptation des CGV. */
  erreurCgv = false;

  get cgvAcceptees(): boolean {
    return this.checkoutForm?.get('cgvAcceptees')?.value === true;
  }

  onSubmitOrder(): void {
    this.orderSubmitted = true;
    this.erreurCommande = '';
    if (!this.cgvAcceptees) {
      this.erreurCgv = true;
      setTimeout(() => document.querySelector('.ck-cgv')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
      return;
    }
    if (this.checkoutForm.invalid) {
      const el = document.querySelector('.ck-input.is-invalid, select.is-invalid');
      if (el) (el as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    this.derniereCommandeContientDocuments = this.items.some(i => i.estDocument);
    this.derniereCommandeNumerique = this.items.some(i => i.lectureSeule);
    if (this.moyenPaiement === 'points') {
      if (!this.paiementPointsPossible) {
        this.erreurCommande = !this.estConnecte
          ? 'Connectez-vous pour payer avec vos points fidélité.'
          : this.carteFidelite && this.carteFidelite.points > 0
            ? 'Vos points ne couvrent pas le total et un document payant ne peut pas être payé à la livraison.'
            : "Vous n'avez aucun point fidélité à utiliser.";
        return;
      }
      this.enregistrerCommande('points');
    } else if (this.moyenPaiement === 'virement') {
      this.enregistrerCommande('virement');
    } else if (this.moyenPaiement === 'carte') {
      this.initierPaiementEnLigne('konnect');
    } else if (this.moyenPaiement === 'flouci') {
      this.initierPaiementEnLigne('flouci');
    } else if (this.moyenPaiement === 'avis') {
      this.initierAvisDeblocage();
    } else {
      this.enregistrerCommande();
    }
  }

  /** Payload commun aux deux moyens de paiement (voir orders.controller.js#construireCommande,
   *  partagé par POST /orders et POST /payments/konnect/initier). */
  private payloadCommande() {
    const valeurs = this.checkoutForm.value;
    const adresseLivraison =
      valeurs.typeLivraison === 'retrait'
        ? 'Retrait en magasin'
        : this.commandeContientFournitures
          ? [valeurs.adresseDetaillee, valeurs.delegation, valeurs.gouvernorat]
              .map((v: string) => (v || '').trim()).filter(Boolean).join(', ')
          : '';

    return {
      cgvAcceptees: this.cgvAcceptees,
      cgvVersion: CGV_VERSION,
      items: this.itemsPayload(),
      total: this.total,
      paiement: this.moyenPaiementLabel,
      adresseLivraison,
      gouvernorat: this.commandeContientFournitures ? valeurs.gouvernorat : '',
      delegation: this.commandeContientFournitures ? valeurs.delegation : '',
      commentaire: (valeurs.commentaire || '').trim(),
      invite: this.estConnecte ? undefined : {
        nom: valeurs.nom, prenom: valeurs.prenom, telephone: valeurs.telephone, email: valeurs.email
      }
    };
  }

  /**
   * Enregistre réellement la commande côté serveur, avec ou sans compte (l'API accepte
   * désormais les deux — voir orders.controller.js#create). Un achat sans compte transmet
   * les coordonnées saisies dans `invite` ; le backend recherche automatiquement un compte
   * existant par e-mail avant de créer un accès invité.
   *
   * « Paiement en ligne » (Konnect) suit un chemin différent (initierPaiementEnLigne ci-dessous) :
   * ici, le paiement à la livraison ou en points (commande finalisée tout de suite) et le
   * virement / versement (commande en attente jusqu'à vérification en caisse).
   */
  private enregistrerCommande(modePaiement?: 'points' | 'virement'): void {
    const valeurs = this.checkoutForm.value;
    this.derniereCommandeEmail = valeurs.email || this.authService.currentUser?.email || '';

    this.chargementCommande = true;
    const payload = modePaiement ? { ...this.payloadCommande(), modePaiement } : this.payloadCommande();
    this.ordersService.create(payload).subscribe({
      next: res => {
        this.chargementCommande = false;
        this.pointsUtilisesCommande = res.pointsUtilises || 0;
        this.montantPointsCommande = res.montantPoints || 0;
        this.resteLivraisonCommande = res.resteALivraison || 0;
        this.montantCommande = this.total;
        this.virementCommande = modePaiement === 'virement'
          ? { numero: res.commande.numero, montant: res.commande.total, fraisLivraison: this.fraisLivraison }
          : null;
        this.pointsGagnes = res.pointsFidelite || 0;
        this.orderConfirmed = true;
        this.cartService.vider();
      },
      error: err => {
        this.chargementCommande = false;
        this.erreurCommande = err.error?.message || "Erreur lors de l'enregistrement de la commande.";
      }
    });
  }

  /**
   * « Paiement en ligne » (Konnect) : la commande est enregistrée côté serveur (statut "En
   * attente", non finalisée — voir payments.controller.js#initierKonnect) puis le navigateur est
   * redirigé EN ENTIER vers la page de paiement hébergée Konnect (jamais un simple lien Angular :
   * il s'agit d'un domaine externe). Le panier n'est vidé qu'après un paiement confirmé — voir
   * PaiementRetourComponent, qui gère le retour succès/échec.
   */
  private initierPaiementEnLigne(passerelle: 'konnect' | 'flouci'): void {
    this.chargementCommande = true;
    this.passerelleRedirection = passerelle === 'flouci' ? 'Flouci' : 'Konnect';
    const init$ = passerelle === 'flouci'
      ? this.paymentsService.initierFlouci(this.payloadCommande())
      : this.paymentsService.initierKonnect(this.payloadCommande());
    init$.subscribe({
      next: res => {
        this.redirectionKonnectEnCours = true;
        window.location.href = res.payUrl;
      },
      error: err => {
        this.chargementCommande = false;
        this.erreurCommande = err.error?.message || "Erreur lors de l'initialisation du paiement en ligne.";
        // Rendre l'erreur visible : sans ça, seul le 400 apparaissait dans la console.
        setTimeout(() => document.querySelector('.ck-erreur-bas')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
      }
    });
  }

  /**
   * Déblocage GRATUIT d'un document payant par avis, en alternative à Konnect — voir
   * avis.controller.js#initierAvis (réservé à un panier ne contenant qu'un seul document payant,
   * voir deblocageParAvisPossible). La commande est enregistrée "En attente" côté serveur, comme
   * pour Konnect : le panier n'est vidé qu'ici (l'accès, lui, n'est donné qu'après validation
   * admin — voir "Mes avis" / e-mail de confirmation une fois approuvé).
   */
  private initierAvisDeblocage(): void {
    const valeurs = this.checkoutForm.value;
    this.derniereCommandeEmail = valeurs.email || this.authService.currentUser?.email || '';

    this.chargementCommande = true;
    this.avisService.initierAvis({
      ...this.payloadCommande(),
      avisTexte: (valeurs.avisTexte || '').trim(),
      avisNote: valeurs.avisNote || 5
    }).subscribe({
      next: () => {
        this.chargementCommande = false;
        this.montantCommande = 0;
        this.avisEnAttenteValidation = true;
        this.orderConfirmed = true;
        this.cartService.vider();
      },
      error: err => {
        this.chargementCommande = false;
        this.erreurCommande = err.error?.message || "Erreur lors de l'envoi de votre avis.";
      }
    });
  }
}
