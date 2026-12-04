import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpClientModule, HTTP_INTERCEPTORS } from '@angular/common/http';
import { TranslateLoader, TranslateModule } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';

/** Charge les dictionnaires de traduction depuis src/assets/i18n/<lang>.json. */
export function creerTraductionLoader(http: HttpClient): TranslateHttpLoader {
  return new TranslateHttpLoader(http, './assets/i18n/', '.json');
}

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { HeaderComponent } from './header/header.component';
import { FooterComponent } from './footer/footer.component';
import { LoginComponent } from './login/login.component';
import { RegisterComponent } from './register/register.component';
import { PanierComponent } from './panier/panier.component';
import { ContactComponent } from './contact/contact.component';
import { HomeComponent } from './home/home.component';
import { BoutiqueComponent } from './boutique/boutique.component';
import { ProduitDetailComponent } from './produit-detail/produit-detail.component';
import { DocumentsAutorisesComponent } from './documents-autorises/documents-autorises.component';
import { DocumentMasterComponent } from './document-master/document-master.component';
import { PaiementRetourComponent } from './paiement-retour/paiement-retour.component';
import { ConfirmDialogComponent } from './shared/confirm-dialog/confirm-dialog.component';
import { LottiePlayerComponent } from './shared/lottie-player/lottie-player.component';
import { SearchableSelectComponent } from './shared/searchable-select/searchable-select.component';
import { FileDropZoneComponent } from './shared/file-drop-zone/file-drop-zone.component';
import { CategoryDialogComponent } from './shared/category-dialog/category-dialog.component';
import { RevealDirective } from './shared/reveal.directive';
import { AuthInterceptor } from './interceptors/auth.interceptor';

import { UserLayoutComponent } from './user/user-layout/user-layout.component';
import { DashbordUserComponent } from './user/dashbord-user/dashbord-user.component';
import { CommandesComponent } from './user/commandes/commandes.component';
import { DocumentsComponent } from './user/documents/documents.component';
import { LecteurPdfComponent } from './shared/lecteur-pdf/lecteur-pdf.component';
import { FavorisComponent } from './user/favoris/favoris.component';
import { PanierComponent as UserPanierComponent } from './user/panier/panier.component';
import { PaiementsComponent } from './user/paiements/paiements.component';
import { ProfilComponent } from './user/profil/profil.component';
import { TicketsFacturesComponent } from './user/tickets-factures/tickets-factures.component';
import { CarteFideliteComponent } from './user/carte-fidelite/carte-fidelite.component';

import { AdminLayoutComponent } from './admin/admin-layout/admin-layout.component';
import { DashbordAdminComponent } from './admin/dashbord-admin/dashbord-admin.component';
import { UtilisateursComponent } from './admin/utilisateurs/utilisateurs.component';
import { CommandesComponent as AdminCommandesComponent } from './admin/commandes/commandes.component';
import { FournisseursComponent as AdminDocumentsComponent } from './admin/fournisseurs/fournisseurs.component';
import { DocumentsProposesComponent } from './admin/documents-proposes/documents-proposes.component';
import { AvisComponent as AdminAvisComponent } from './admin/avis/avis.component';
import { ProduitsComponent } from './admin/produits/produits.component';
import { AdminProfilComponent } from './admin/profil/admin-profil.component';
import { MentionsLegalesComponent } from './legal/mentions-legales.component';
import { CgvComponent } from './legal/cgv.component';
import { ConfidentialiteComponent } from './legal/confidentialite.component';
import { InfoLegaleComponent } from './legal/info-legale.component';
import { LibelleTndPipe, TndPipe } from './shared/prix.pipes';

@NgModule({
  declarations: [
    AppComponent,
    HeaderComponent,
    FooterComponent,
    MentionsLegalesComponent,
    CgvComponent,
    ConfidentialiteComponent,
    InfoLegaleComponent,
    TndPipe,
    LibelleTndPipe,
    LoginComponent,
    RegisterComponent,
    PanierComponent,
    ContactComponent,
    HomeComponent,
    BoutiqueComponent,
    ProduitDetailComponent,
    DocumentsAutorisesComponent,
    // Page « Document Master » (fiches gérées depuis la caisse, ajout au panier / commande).
    DocumentMasterComponent,
    PaiementRetourComponent,
    ConfirmDialogComponent,
    LottiePlayerComponent,
    SearchableSelectComponent,
    FileDropZoneComponent,
    CategoryDialogComponent,
    RevealDirective,
    UserLayoutComponent,
    DashbordUserComponent,
    CommandesComponent,
    DocumentsComponent,
    LecteurPdfComponent,
    FavorisComponent,
    UserPanierComponent,
    PaiementsComponent,
    ProfilComponent,
    TicketsFacturesComponent,
    CarteFideliteComponent,
    AdminLayoutComponent,
    DashbordAdminComponent,
    UtilisateursComponent,
    AdminCommandesComponent,
    AdminDocumentsComponent,
    DocumentsProposesComponent,
    AdminAvisComponent,
    ProduitsComponent,
    AdminProfilComponent
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    FormsModule,
    ReactiveFormsModule,
    CommonModule,
    HttpClientModule,
    TranslateModule.forRoot({
      defaultLanguage: 'fr',
      loader: {
        provide: TranslateLoader,
        useFactory: creerTraductionLoader,
        deps: [HttpClient]
      }
    })
  ],
  providers: [{ provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true }],
  bootstrap: [AppComponent]
})
export class AppModule { }
