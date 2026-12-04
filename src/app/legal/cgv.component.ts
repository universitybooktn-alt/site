import { Component } from '@angular/core';
import { PageLegale } from './page-legale';

@Component({
  selector: 'app-cgv',
  templateUrl: './cgv.component.html',
  styleUrls: ['./pages-legales.css']
})
export class CgvComponent extends PageLegale {
  protected readonly titrePage = 'Conditions générales de vente';
  protected readonly description = 'Conditions générales de vente d’University Book : commande, prix en TND, paiement Flouci, livraison, rétractation, retours et remboursements.';

  readonly sections = [
    'Objet et champ d’application', 'Identification du vendeur', 'Produits et disponibilité', 'Prix et devise',
    'Processus de commande', 'Modalités de paiement', 'Sécurité des transactions', 'Livraison et frais',
    'Délais de livraison', 'Annulation des commandes', 'Rétractation et retours', 'Échanges', 'Remboursements',
    'Produits endommagés ou non conformes', 'Responsabilité des parties', 'Service client et réclamations',
    'Résolution amiable des litiges', 'Droit applicable et juridictions'
  ];

  aller(n: number): void {
    document.getElementById('cgv-' + n)?.scrollIntoView({ behavior: 'smooth' });
  }
}
