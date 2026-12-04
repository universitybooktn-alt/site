import { formaterPrix, libelleEnTnd } from './prix.util';

describe('Prix en TND', () => {
  it('trois décimales et la devise TND', () => {
    expect(formaterPrix(25)).toBe('25.000 TND');
    expect(formaterPrix(49.5)).toBe('49.500 TND');
    expect(formaterPrix(120)).toBe('120.000 TND');
    expect(formaterPrix(1234.5678)).toBe('1234.568 TND');
  });

  it('valeur absente ou invalide : zéro, jamais « -0.000 »', () => {
    expect(formaterPrix(undefined)).toBe('0.000 TND');
    expect(formaterPrix('abc')).toBe('0.000 TND');
    expect(formaterPrix(-0.0000001)).toBe('0.000 TND');
  });

  it('ancien libellé enregistré affiché en TND, sans toucher au reste', () => {
    expect(libelleEnTnd('Points fidélité (10 pts = 1.000 DT) + Paiement à la livraison (4.000 DT)'))
      .toBe('Points fidélité (10 pts = 1.000 TND) + Paiement à la livraison (4.000 TND)');
    expect(libelleEnTnd('Paiement en ligne (Flouci)')).toBe('Paiement en ligne (Flouci)');
  });
});
