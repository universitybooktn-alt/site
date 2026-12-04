import { Component, Input } from '@angular/core';

/** Information de l'entreprise : sa valeur, ou un repère bien visible tant qu'elle n'est pas
 *  renseignée dans config/entreprise.config.ts. `aValider` : point à confirmer par le propriétaire. */
@Component({
  selector: 'app-info-legale',
  template: `<ng-container *ngIf="valeur; else manquant"><bdi>{{ valeur }}</bdi><ng-container *ngIf="aConfirmer">&ngsp;<mark class="lg-a-completer">[À CONFIRMER : {{ aConfirmer }}]</mark></ng-container></ng-container>
<ng-template #manquant><mark class="lg-a-completer">[{{ aValider ? 'À VALIDER' : 'À COMPLÉTER' }} : {{ libelle || aValider }}]</mark></ng-template>`,
  styles: [`.lg-a-completer { padding: 1px 6px; border-radius: 6px; background: #FEF3C7; color: #92400E; font-weight: 600; }`]
})
export class InfoLegaleComponent {
  @Input() valeur: string | null | undefined = null;
  @Input() libelle = '';
  @Input() aValider = '';
  /** Valeur connue mais pas encore confirmée par un document officiel ou un tableau de bord. */
  @Input() aConfirmer = '';
}
