import { Component } from '@angular/core';
import { ENTREPRISE } from '../config/entreprise.config';

@Component({
  selector: 'app-footer',
  templateUrl: './footer.component.html',
  styleUrls: ['./footer.component.css']
})
export class FooterComponent {
  readonly e = ENTREPRISE;
  readonly annee = new Date().getFullYear();

}
