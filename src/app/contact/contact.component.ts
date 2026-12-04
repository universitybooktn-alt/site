import { Component } from '@angular/core';
import { ENTREPRISE } from '../config/entreprise.config';
import { ContactService } from '../services/contact.service';

@Component({
  selector: 'app-contact',
  templateUrl: './contact.component.html',
  styleUrls: ['./contact.component.css']
})
export class ContactComponent {
  readonly e = ENTREPRISE;
  readonly lienCarte = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ENTREPRISE.adresseSiege || '')}`;

  form = {
    nom: '',
    email: '',
    sujet: '',
    message: ''
  };

  submitted = false;
  envoiEnCours = false;
  erreur = '';

  constructor(private contact: ContactService) {}

  send(): void {
    if (this.envoiEnCours) return;
    this.submitted = false;
    this.erreur = '';
    this.envoiEnCours = true;
    this.contact.envoyer(this.form).subscribe({
      next: () => {
        this.envoiEnCours = false;
        this.submitted = true;
        this.form = { nom: '', email: '', sujet: '', message: '' };
      },
      error: err => {
        this.envoiEnCours = false;
        this.erreur = err.error?.message
          || `Envoi impossible : écrivez-nous à ${ENTREPRISE.email} ou appelez le ${ENTREPRISE.telephone}.`;
      }
    });
  }
}
