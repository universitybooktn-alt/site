import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { CGV_VERSION, ENTREPRISE } from '../config/entreprise.config';
import { FooterComponent } from '../footer/footer.component';
import { PanierComponent } from '../panier/panier.component';
import { CartService } from '../services/cart.service';
import { OrdersService } from '../services/orders.service';
import { PaymentsService } from '../services/payments.service';
import { moduleDeTest } from '../testing/module-de-test';
import { CgvComponent } from './cgv.component';
import { ConfidentialiteComponent } from './confidentialite.component';
import { InfoLegaleComponent } from './info-legale.component';
import { MentionsLegalesComponent } from './mentions-legales.component';

describe('Pages légales', () => {
  beforeEach(() => TestBed.configureTestingModule(
    moduleDeTest(MentionsLegalesComponent, CgvComponent, ConfidentialiteComponent, InfoLegaleComponent, FooterComponent)));

  it('informations confirmées affichées, informations manquantes signalées', () => {
    const fixture = TestBed.createComponent(MentionsLegalesComponent);
    fixture.detectChanges();
    const texte = (fixture.nativeElement as HTMLElement).textContent!;
    expect(texte).toContain('1488077K');
    expect(texte).toContain(ENTREPRISE.email);
    expect(texte).toContain(ENTREPRISE.telephone);
    expect(texte).toContain('Forme juridiqueSARL');
    expect(texte).not.toContain('À CONFIRMER');
    expect(texte).toContain(`Adresse de retrait et de retour${ENTREPRISE.adresseRetrait}`);
    expect(texte).toContain('Registre National des Entreprises1488077K');
    expect(texte).not.toContain('Dénomination légale');
    expect(texte).not.toContain('[À ');
    expect(texte).toContain('Kamel Ben Chida');
    expect(TestBed.inject(Title).getTitle()).toBe('Mentions légales — University Book');
  });

  it('CGV : 18 sections, frais en TND', () => {
    const fixture = TestBed.createComponent(CgvComponent);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelectorAll('h2[id^="cgv-"]').length).toBe(18);
    expect(page.textContent).toContain('9.000 TND');
    expect(page.textContent).not.toContain('[À ');
    expect(page.textContent).toContain('2 à 5 jours ouvrables');
    // Le délai proposé de remboursement ne doit jamais effacer le plafond légal.
    expect(page.textContent).toContain('7 jours ouvrables après la validation de l’annulation ou du retour');
    expect(page.textContent).toContain('10 jours ouvrables à compter de la date de retour');
    expect(page.textContent).toContain('2 jours ouvrables');
    // Aucune exclusion générale du retour des documents numériques ou des photocopies.
    expect(page.textContent).toContain('n’exclut pas de manière générale');
    expect(page.textContent).not.toContain('rétractation n’est pas possible');
    // Conditions validées par le propriétaire : plus de bandeau.
    expect(page.textContent).not.toContain('en attente de validation');
  });

  it('politique de confidentialité : contact et date de mise à jour', () => {
    const fixture = TestBed.createComponent(ConfidentialiteComponent);
    fixture.detectChanges();
    const texte = (fixture.nativeElement as HTMLElement).textContent!;
    expect(texte).toContain(ENTREPRISE.email);
    expect(texte).toContain('Dernière mise à jour');
    expect(texte).not.toContain('[À ');
    expect(texte).toContain(`ResponsableKamel Ben Chida (University Book)Adresse${ENTREPRISE.adresseSiege}`);
    expect(texte).not.toContain('Déclaration à l’INPDP');
    for (const duree of ['3 ans après la dernière activité', '1 an après leur clôture', '6 mois']) expect(texte).toContain(duree);
  });

  it('pied de page : trois liens légaux et année en cours', () => {
    const fixture = TestBed.createComponent(FooterComponent);
    fixture.detectChanges();
    const liens = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a')).map(a => a.getAttribute('href'));
    for (const route of ['/mentions-legales', '/conditions-generales-de-vente', '/politique-de-confidentialite']) {
      expect(liens).toContain(route);
    }
    expect(fixture.componentInstance.annee).toBe(new Date().getFullYear());
  });
});

describe('Paiement : acceptation des CGV', () => {
  beforeEach(() => {
    localStorage.removeItem('ub_panier');
    TestBed.configureTestingModule(moduleDeTest(PanierComponent));
  });
  afterEach(() => localStorage.removeItem('ub_panier'));

  function ouvrir() {
    TestBed.inject(CartService).ajouter({ id: 1, titre: 'Livre', categorie: 'Droit', prix: 10, icone: 'fa-book' });
    const fixture = TestBed.createComponent(PanierComponent);
    fixture.detectChanges();
    const panier = fixture.componentInstance;
    panier.openCheckout();
    panier.checkoutForm.patchValue({ prenom: 'Client', nom: 'Test', telephone: '20000000', gouvernorat: 'Tunis', delegation: 'Carthage' });
    panier.etapeCheckout = 'paiement';
    fixture.detectChanges();
    return { fixture, panier };
  }

  it('case décochée d’avance, bouton désactivé, rien envoyé et message affiché', fakeAsync(() => {
    const commandes = spyOn(TestBed.inject(OrdersService), 'create').and.callThrough();
    const flouci = spyOn(TestBed.inject(PaymentsService), 'initierFlouci').and.callThrough();
    const { fixture, panier } = ouvrir();
    const page = fixture.nativeElement as HTMLElement;
    const case_ = page.querySelector<HTMLInputElement>('.ck-cgv input')!;
    expect(case_.checked).toBeFalse();
    const bouton = page.querySelector<HTMLButtonElement>('.ck-footer button[type=submit]')!;
    expect(bouton.getAttribute('aria-disabled')).toBe('true');
    bouton.click();
    panier.onSubmitOrder();
    tick();
    fixture.detectChanges();
    expect(commandes).not.toHaveBeenCalled();
    expect(flouci).not.toHaveBeenCalled();
    expect(page.querySelector('.ck-cgv [role=alert]')?.textContent).toContain('Vous devez accepter');
  }));

  it('case cochée : la commande part avec la version des CGV', () => {
    const commandes = spyOn(TestBed.inject(OrdersService), 'create').and.callThrough();
    const { fixture, panier } = ouvrir();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.ck-cgv input')!.click();
    fixture.detectChanges();
    expect(panier.checkoutForm.valid).withContext(JSON.stringify(Object.entries(panier.checkoutForm.controls).filter(([, c]) => c.invalid).map(([n]) => n))).toBeTrue();
    panier.onSubmitOrder();
    expect(commandes).toHaveBeenCalledOnceWith(jasmine.objectContaining({ cgvAcceptees: true, cgvVersion: CGV_VERSION }));
  });

  it('une réouverture du tunnel redécoche la case', () => {
    const { panier } = ouvrir();
    panier.checkoutForm.patchValue({ cgvAcceptees: true });
    panier.openCheckout();
    expect(panier.cgvAcceptees).toBeFalse();
  });
});
