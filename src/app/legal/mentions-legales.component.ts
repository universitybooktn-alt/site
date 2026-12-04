import { Component } from '@angular/core';
import { PageLegale } from './page-legale';

@Component({
  selector: 'app-mentions-legales',
  templateUrl: './mentions-legales.component.html',
  styleUrls: ['./pages-legales.css']
})
export class MentionsLegalesComponent extends PageLegale {
  protected readonly titrePage = 'Mentions légales';
  protected readonly description = 'Identification de l’éditeur du site University Book, coordonnées, hébergeur, propriété intellectuelle et droit applicable.';
}
