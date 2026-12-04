import { Pipe, PipeTransform } from '@angular/core';
import { formaterPrix, libelleEnTnd } from './prix.util';

/** `{{ montant | tnd }}` → « 25.000 TND ». */
@Pipe({ name: 'tnd' })
export class TndPipe implements PipeTransform {
  transform(valeur: number | string | null | undefined): string {
    return formaterPrix(valeur);
  }
}

/** Libellé enregistré (mode de paiement, activité) : ancienne mention « DT » affichée « TND ». */
@Pipe({ name: 'libelleTnd' })
export class LibelleTndPipe implements PipeTransform {
  transform(texte: string | null | undefined): string {
    return libelleEnTnd(texte);
  }
}
