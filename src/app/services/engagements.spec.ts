import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ContactComponent } from '../contact/contact.component';
import { RegisterComponent } from '../register/register.component';
import { moduleDeTest } from '../testing/module-de-test';
import { CartService } from './cart.service';

const JOUR = 24 * 3600 * 1000;

describe('Panier abandonné', () => {
  beforeEach(() => TestBed.configureTestingModule(moduleDeTest()));
  afterEach(() => { localStorage.removeItem('ub_panier'); localStorage.removeItem('ub_panier_maj'); });

  const enregistrer = (jours: number) => {
    localStorage.setItem('ub_panier', JSON.stringify([{ id: 1, titre: 'Livre', categorie: 'Droit', prix: 10, quantite: 1, icone: 'fa-book' }]));
    localStorage.setItem('ub_panier_maj', String(Date.now() - jours * JOUR));
  };

  it('effacé après 30 jours sans modification', () => {
    enregistrer(31);
    expect(TestBed.inject(CartService).items.length).toBe(0);
    expect(localStorage.getItem('ub_panier')).toBeNull();
  });

  it('conservé en deçà', () => {
    enregistrer(29);
    expect(TestBed.inject(CartService).items.length).toBe(1);
  });
});

describe('Formulaire de contact', () => {
  beforeEach(() => TestBed.configureTestingModule(moduleDeTest(ContactComponent)));

  it('succès annoncé seulement après l’envoi par le serveur', () => {
    const composant = TestBed.createComponent(ContactComponent).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    composant.form = { nom: 'Client', email: 'client@example.com', sujet: 's', message: 'Bonjour à tous' };
    composant.send();
    expect(composant.submitted).toBeFalse();
    http.expectOne(r => r.url.endsWith('/contact')).flush({ message: 'Envoi impossible' }, { status: 502, statusText: 'Bad Gateway' });
    expect(composant.submitted).toBeFalse();
    expect(composant.erreur).toBe('Envoi impossible');
    expect(composant.form.message).toBe('Bonjour à tous');
    composant.send();
    http.expectOne(r => r.url.endsWith('/contact')).flush({ message: 'Message envoyé.' });
    expect(composant.submitted).toBeTrue();
  });
});

describe('Inscription', () => {
  beforeEach(() => TestBed.configureTestingModule(moduleDeTest(RegisterComponent)));

  it('impossible sans certifier avoir 18 ans', () => {
    const composant = TestBed.createComponent(RegisterComponent).componentInstance;
    Object.assign(composant, { nom: 'Client', email: 'c@example.com', telephone: '20000000', motDePasse: 'secret1', confirmation: 'secret1', accepteConditions: true });
    composant.register();
    TestBed.inject(HttpTestingController).expectNone(r => r.url.endsWith('/register'));
    expect(composant.erreur).toContain('18 ans');
  });
});
