import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { TranslateService } from '@ngx-translate/core';
import { ConfirmDialogService } from './confirm-dialog.service';
import { POLITIQUE } from '../config/entreprise.config';

export interface PanierItem {
  id: number;
  titre: string;
  categorie: string;
  prix: number;
  quantite: number;
  icone: string;
  /** URL de la photo produit (déjà résolue via photoUrl) — absente si le produit n'a pas de vraie photo. */
  image?: string;
  /** Description de la variante sélectionnée (ex. "Rouge / A4"), le cas échéant. */
  variante?: string;
  /**
   * Contexte "document numérique" : permet, à la commande, de créer automatiquement
   * l'accès correspondant dans Mes Documents (voir OrdersService/DocumentsService).
   */
  estDocument?: boolean;
  /** Version numérique d'un produit : lecture en ligne, un seul exemplaire par compte. */
  lectureSeule?: boolean;
  /** Dernier jour d'accès annoncé pour une version numérique — vide = illimité. */
  accesJusquau?: string;
  produitId?: number;
  type?: string;
  auteur?: string;
}

/** Un panier est soit « papier » (articles à livrer ou retirer), soit « numérique » (documents
 *  reçus dans le compte) — jamais les deux. */
export type TypePanier = 'papier' | 'numerique';

export function typeArticle(article: { estDocument?: boolean }): TypePanier {
  return article.estDocument ? 'numerique' : 'papier';
}

type ArticleAjoute = Omit<PanierItem, 'quantite'>;

const STORAGE_KEY = 'ub_panier';
/** Dernière modification du panier : au-delà du délai de conservation, il est effacé. */
const DATE_KEY = 'ub_panier_maj';

@Injectable({ providedIn: 'root' })
export class CartService {

  private itemsSubject = new BehaviorSubject<PanierItem[]>(this.lire());
  items$ = this.itemsSubject.asObservable();

  /** État d'ouverture du panneau panier (drawer), piloté depuis n'importe quel composant (header, boutique…). */
  private ouvertSubject = new BehaviorSubject<boolean>(false);
  ouvert$ = this.ouvertSubject.asObservable();

  constructor(private dialogue: ConfirmDialogService, private translate: TranslateService) {}

  get estOuvert(): boolean {
    return this.ouvertSubject.value;
  }

  ouvrirPanier(): void {
    this.ouvertSubject.next(true);
  }

  fermerPanier(): void {
    this.ouvertSubject.next(false);
  }

  togglePanier(): void {
    this.ouvertSubject.next(!this.ouvertSubject.value);
  }

  private lire(): PanierItem[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const maj = Number(localStorage.getItem(DATE_KEY));
      if (raw && maj && Date.now() - maj > POLITIQUE.paniersAbandonnesJours * 24 * 3600 * 1000) {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(DATE_KEY);
        return [];
      }
      // Panier antérieur à la règle : le délai court à partir de maintenant.
      if (raw && !maj) localStorage.setItem(DATE_KEY, String(Date.now()));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  private ecrire(items: PanierItem[]): void {
    this.itemsSubject.next(items);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    localStorage.setItem(DATE_KEY, String(Date.now()));
  }

  get items(): PanierItem[] {
    return this.itemsSubject.value;
  }

  get count(): number {
    return this.items.reduce((acc, i) => acc + i.quantite, 0);
  }

  get total(): number {
    return this.items.reduce((acc, i) => acc + i.prix * i.quantite, 0);
  }

  /** Alias sémantique de `total`, utilisé pour l'affichage du résumé du panier latéral. */
  get sousTotal(): number {
    return this.total;
  }

  /** Panier constitué avant la règle (ou repris d'une ancienne commande) : le client doit choisir. */
  get estMelange(): boolean {
    return new Set(this.items.map(typeArticle)).size > 1;
  }

  nombreDeType(type: TypePanier): number {
    return this.items.filter(i => typeArticle(i) === type).length;
  }

  /** Ne garde que les articles d'un type. */
  garder(type: TypePanier): void {
    this.ecrire(this.items.filter(i => typeArticle(i) === type));
  }

  /**
   * Ajoute un article. S'il n'est pas du même type que le panier (papier / numérique), le client
   * choisit : remplacer le panier, ou le garder tel quel (rien n'est alors ajouté → `false`).
   * Sans conflit, l'ajout est immédiat.
   */
  async ajouter(produit: ArticleAjoute, quantite: number = 1): Promise<boolean> {
    const type = typeArticle(produit);
    if (this.items.some(i => typeArticle(i) !== type)) {
      const cle = type === 'numerique' ? 'cartType.addDigital' : 'cartType.addPaper';
      const remplacer = await this.dialogue.confirmer({
        titre: this.translate.instant('cartType.title'),
        message: this.translate.instant(cle),
        icone: type === 'numerique' ? 'fa-tablet-screen-button' : 'fa-book',
        labelConfirmer: this.translate.instant('cartType.replace'),
        labelAnnuler: this.translate.instant('cartType.keep')
      });
      if (!remplacer) return false;
      this.garder(type);
    }
    this.inserer(produit, quantite);
    this.ouvrirPanier();
    return true;
  }

  /** Remet au panier les articles d'une commande passée ; un mélange éventuel est signalé sur la
   *  page panier, où le client choisit. */
  reprendre(articles: { article: ArticleAjoute; quantite: number }[]): void {
    articles.forEach(a => this.inserer(a.article, a.quantite));
  }

  private inserer(produit: ArticleAjoute, quantite: number): void {
    const items = [...this.items];
    const existant = items.find(i => i.id === produit.id && (i.variante || '') === (produit.variante || ''));
    if (existant) {
      existant.quantite = produit.lectureSeule ? 1 : existant.quantite + quantite;
      // Réattache les métadonnées les plus récentes : si cet article était déjà dans le
      // panier (localStorage) avant l'ajout du contexte "document numérique", un simple
      // incrément de quantité laisserait estDocument/produitId/type/auteur manquants et
      // empêcherait la création de l'accès dans Mes Documents à la commande.
      // Prix à jour (il peut avoir changé en caisse) : le serveur refuse un ancien prix.
      existant.prix = produit.prix;
      existant.estDocument = produit.estDocument;
      existant.lectureSeule = produit.lectureSeule;
      existant.accesJusquau = produit.accesJusquau;
      existant.produitId = produit.produitId;
      existant.type = produit.type;
      existant.auteur = produit.auteur;
      existant.image = produit.image;
    } else {
      items.push({ ...produit, quantite: produit.lectureSeule ? 1 : quantite });
    }
    this.ecrire(items);
  }

  incrementer(id: number, variante?: string): void {
    this.ecrire(this.items.map(i =>
      i.id === id && (i.variante || '') === (variante || '') && !i.lectureSeule ? { ...i, quantite: i.quantite + 1 } : i
    ));
  }

  decrementer(id: number, variante?: string): void {
    this.ecrire(this.items.map(i =>
      i.id === id && (i.variante || '') === (variante || '') && i.quantite > 1 ? { ...i, quantite: i.quantite - 1 } : i
    ));
  }

  supprimer(id: number, variante?: string): void {
    this.ecrire(this.items.filter(i => !(i.id === id && (i.variante || '') === (variante || ''))));
  }

  vider(): void {
    this.ecrire([]);
  }
}
