import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface MessageContact {
  nom: string;
  email: string;
  sujet: string;
  message: string;
}

/** Formulaire de la page Contact : le serveur transmet le message à la boutique par e-mail. */
@Injectable({ providedIn: 'root' })
export class ContactService {
  constructor(private http: HttpClient) {}

  envoyer(message: MessageContact): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${environment.apiUrl}/contact`, message);
  }
}
