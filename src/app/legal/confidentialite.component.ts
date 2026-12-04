import { Component } from '@angular/core';
import { PageLegale } from './page-legale';

@Component({
  selector: 'app-confidentialite',
  templateUrl: './confidentialite.component.html',
  styleUrls: ['./pages-legales.css']
})
export class ConfidentialiteComponent extends PageLegale {
  protected readonly titrePage = 'Politique de confidentialité';
  protected readonly description = 'Données personnelles traitées par University Book, finalités, destinataires, conservation et droits des utilisateurs en Tunisie.';
}
