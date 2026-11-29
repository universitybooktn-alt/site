import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

/** Catégorie (parent = null) ou sous-catégorie (parent = id de la catégorie). */
export interface CategorieMaster {
  id: string;
  nom: string;
  parent: string | null;
}

export interface FicheMaster {
  id: string;
  /** Id numérique (hash du _id) utilisé pour le panier / la commande. */
  produitId: number;
  categorie: string;
  sousCategorie: string;
  numero: number;
  titre: string;
  annee: string;
  auteur: string;
  nbPages: number;
  prix: number;
  /** Un fichier est lié à la fiche en caisse : version numérique lisible dès l'achat. */
  versionNumerique?: boolean;
  /** Prix de la version numérique saisi en caisse — 0/absent = même prix que le papier. */
  prixNumerique?: number;
  /** Dernier jour d'accès à la version numérique — vide = illimité. */
  accesJusquau?: string;
}

/** Fiches « Document Master » (exposés, mémoires, conférences…) gérées depuis la caisse —
 *  lecture seule, API publique (voir backend/controllers/documentsMaster.controller.js#listPublic). */
@Injectable({ providedIn: 'root' })
export class DocumentsMasterService {
  constructor(private http: HttpClient) {}

  lister(): Observable<{ categories: CategorieMaster[]; fiches: FicheMaster[] }> {
    return this.http.get<{ categories: CategorieMaster[]; fiches: FicheMaster[] }>(
      `${environment.apiUrl}/catalogue/documents-master`
    );
  }
}
