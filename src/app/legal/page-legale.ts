import { Directive, OnDestroy, OnInit, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import {
  CGV_DATE, CGV_VERSION, CONFIDENTIALITE_DATE, DELAI_LIVRAISON, DUREES_CONSERVATION, ENTREPRISE,
  FRAIS_LIVRAISON_DOMICILE, POLITIQUE
} from '../config/entreprise.config';

/** Base des pages légales : informations de l'entreprise, titre et description pour le
 *  référencement, arrivée en haut de page (ou sur la section demandée). */
@Directive()
export abstract class PageLegale implements OnInit, OnDestroy {
  readonly e = ENTREPRISE;
  readonly fraisLivraison = FRAIS_LIVRAISON_DOMICILE;
  readonly politique = POLITIQUE;
  readonly delaiLivraison = DELAI_LIVRAISON;
  readonly conservation = DUREES_CONSERVATION;
  readonly cgvVersion = CGV_VERSION;
  readonly cgvDate = CGV_DATE;
  readonly confidentialiteDate = CONFIDENTIALITE_DATE;

  protected abstract readonly titrePage: string;
  protected abstract readonly description: string;

  private readonly titre = inject(Title);
  private readonly meta = inject(Meta);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);

  ngOnInit(): void {
    this.titre.setTitle(`${this.titrePage} — ${ENTREPRISE.nomSite}`);
    this.meta.updateTag({ name: 'description', content: this.description });
    const ancre = this.route.snapshot.fragment;
    setTimeout(() => {
      const section = ancre ? this.document.getElementById(ancre) : null;
      if (section) section.scrollIntoView();
      else window.scrollTo(0, 0);
    });
  }

  ngOnDestroy(): void {
    this.titre.setTitle(ENTREPRISE.nomSite);
    this.meta.removeTag('name="description"');
  }
}
