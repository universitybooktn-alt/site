import { Component } from '@angular/core';
import { ENTREPRISE } from '../config/entreprise.config';

@Component({
  selector: 'app-contact',
  templateUrl: './contact.component.html',
  styleUrls: ['./contact.component.css']
})
export class ContactComponent {
  readonly e = ENTREPRISE;

  form = {
    nom: '',
    email: '',
    sujet: '',
    message: ''
  };

  submitted = false;

  send(): void {
    this.submitted = true;
  }
}
