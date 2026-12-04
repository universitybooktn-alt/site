import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { HomeComponent } from './home/home.component';
import { LoginComponent } from './login/login.component';
import { RegisterComponent } from './register/register.component';
import { PanierComponent } from './panier/panier.component';
import { ContactComponent } from './contact/contact.component';
import { BoutiqueComponent } from './boutique/boutique.component';
import { ProduitDetailComponent } from './produit-detail/produit-detail.component';
import { DocumentsAutorisesComponent } from './documents-autorises/documents-autorises.component';
import { DocumentMasterComponent } from './document-master/document-master.component';
import { PaiementRetourComponent } from './paiement-retour/paiement-retour.component';
import { userGuard, adminGuard } from './guards/auth.guard';

import { UserLayoutComponent } from './user/user-layout/user-layout.component';
import { DashbordUserComponent } from './user/dashbord-user/dashbord-user.component';
import { CommandesComponent } from './user/commandes/commandes.component';
import { DocumentsComponent } from './user/documents/documents.component';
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

const routes: Routes = [
  { path: '', component: HomeComponent },
  { path: 'boutique', component: BoutiqueComponent },
  { path: 'produit/:id', component: ProduitDetailComponent },
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  { path: 'panier', component: PanierComponent },
  { path: 'panier/paiement-retour', component: PaiementRetourComponent },
  { path: 'contact', component: ContactComponent },
  { path: 'mentions-legales', component: MentionsLegalesComponent },
  { path: 'conditions-generales-de-vente', component: CgvComponent },
  { path: 'politique-de-confidentialite', component: ConfidentialiteComponent },
  { path: 'documents-autorises', component: DocumentsAutorisesComponent },
  { path: 'document-master', component: DocumentMasterComponent },
  {
    path: 'user',
    component: UserLayoutComponent,
    canActivate: [userGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: DashbordUserComponent },
      { path: 'commandes', component: CommandesComponent },
      { path: 'documents', component: DocumentsComponent },
      { path: 'documents-autorises', component: DocumentsAutorisesComponent },
      { path: 'tickets-factures', component: TicketsFacturesComponent },
      { path: 'carte-fidelite', component: CarteFideliteComponent },
      { path: 'favoris', component: FavorisComponent },
      { path: 'panier', component: UserPanierComponent },
      { path: 'paiements', component: PaiementsComponent },
      { path: 'profil', component: ProfilComponent }
    ]
  },
  {
    path: 'admin',
    component: AdminLayoutComponent,
    canActivate: [adminGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: DashbordAdminComponent },
      { path: 'utilisateurs', component: UtilisateursComponent },
      { path: 'commandes', component: AdminCommandesComponent },
      { path: 'documents', component: AdminDocumentsComponent },
      { path: 'documents-proposes', component: DocumentsProposesComponent },
      { path: 'avis', component: AdminAvisComponent },
      { path: 'produits', component: ProduitsComponent },
      { path: 'profil', component: AdminProfilComponent }
    ]
  }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
