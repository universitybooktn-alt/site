import { AfterViewInit, Component, ElementRef, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import { UserService } from '../services/user.service';
import { environment } from '../../environments/environment';
import { ConfirmDialogService } from '../services/confirm-dialog.service';

// Widget chargé globalement via <script> dans index.html (async/defer) — voir initGoogle().
declare const google: {
  accounts: {
    id: {
      initialize: (config: Record<string, unknown>) => void;
      renderButton: (container: HTMLElement, options: Record<string, unknown>) => void;
    };
  };
} | undefined;

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements AfterViewInit {
  identifiant: string = '';
  motDePasse: string = '';
  souvenir: boolean = false;
  showPassword: boolean = false;

  chargement: boolean = false;
  erreur: string = '';

  // ── Étape 2 de la connexion : vérification par code OTP envoyé par e-mail ──
  otpRequis        = false;
  otpSession       = '';
  otpCode          = '';
  otpErreur        = '';
  otpChargement    = false;
  otpResendCooldown = 0;
  private otpCooldownInterval: ReturnType<typeof setInterval> | null = null;

  // ── Modale "mot de passe oublié" — un seul champ, email OU numéro WhatsApp : le code est
  // envoyé par e-mail si une adresse email est saisie, par WhatsApp si c'est un numéro (voir
  // détection dans onSendForgotOtp()). Les étapes 2 et 3 retiennent la méthode choisie
  // (`forgotMethod`) pour appeler le bon couple d'endpoints jusqu'au bout du flux.
  showForgotModal    = false;
  forgotStep: 1 | 2 | 3 = 1;          // 1 = identifiant, 2 = OTP, 3 = nouveau mot de passe
  forgotMethod: 'email' | 'whatsapp' | null = null;
  forgotIdentifiant        = '';
  forgotIdentifiantTouched = false;
  forgotLoading      = false;
  forgotError        = '';

  forgotOtpInput          = '';
  forgotOtpTouched        = false;
  forgotOtpVerifyLoading  = false;
  forgotOtpError          = '';
  forgotOtpResendCooldown = 0;
  forgotResetToken        = '';
  private forgotCooldownInterval: ReturnType<typeof setInterval> | null = null;

  forgotNewPassword           = '';
  forgotNewPasswordTouched    = false;
  forgotShowNewPassword       = false;
  forgotConfirmPassword       = '';
  forgotConfirmPasswordTouched = false;
  forgotResetLoading           = false;
  forgotResetError             = '';
  forgotResetSuccess           = false;

  /** Destination après connexion réussie si fournie en query param (ex. depuis le panier :
   *  /login?returnUrl=/panier?checkout=1). Doit être un chemin interne ("/…") — sinon ignorée. */
  private returnUrl: string | null = null;

  // ── "Continuer avec Google" ──
  @ViewChild('googleBtn') private googleBtnContainer?: ElementRef<HTMLElement>;
  readonly googleDisponible = !!environment.googleClientId;
  private googleChargementTentatives = 0;

  // ── Complétion obligatoire du numéro de téléphone après "Continuer avec Google" ──
  // Google (Identity Services, simple bouton de connexion) ne transmet jamais de numéro de
  // téléphone dans son jeton d'identité (seulement nom/e-mail/photo) — contrairement à
  // l'inscription classique (register.component.ts) où il est désormais obligatoire. On le
  // demande donc ici juste après une connexion Google réussie si le compte n'en a pas encore un,
  // avant de rediriger — qu'il s'agisse d'un compte tout juste créé ou d'un compte Google plus
  // ancien, d'avant cette exigence.
  googlePhoneModalOuvert = false;
  googlePhoneValue = '';
  googlePhoneTouched = false;
  googlePhoneChargement = false;
  googlePhoneErreur = '';

  constructor(
    private authService: AuthService,
    private userService: UserService,
    private router: Router,
    route: ActivatedRoute,
    private dialogue: ConfirmDialogService
  ) {
    // Redirection déclenchée par l'intercepteur HTTP quand le jeton stocké a été rejeté (401) —
    // voir auth.interceptor.ts. On informe l'utilisateur plutôt que de le renvoyer ici sans
    // explication.
    if (route.snapshot.queryParamMap.get('sessionExpiree') === '1') {
      this.erreur = 'Votre session a expiré. Veuillez vous reconnecter.';
    }
    const retour = route.snapshot.queryParamMap.get('returnUrl');
    if (retour && retour.startsWith('/')) this.returnUrl = retour;
  }

  /** Redirige vers `returnUrl` s'il a été fourni, sinon vers l'espace de l'utilisateur. */
  private redirigerApresConnexion(): void {
    this.router.navigateByUrl(this.returnUrl || this.authService.espaceUrl);
  }

  // ═══════════════════════════════════
  // "CONTINUER AVEC GOOGLE"
  // ═══════════════════════════════════

  ngAfterViewInit(): void {
    if (this.googleDisponible) this.initGoogle();
  }

  /** Le script Google Identity Services est chargé en async/defer (index.html) : peut ne pas
   *  encore être prêt au premier rendu du composant — on retente pendant quelques secondes. */
  private initGoogle(): void {
    if (google && this.googleBtnContainer) {
      google.accounts.id.initialize({
        client_id: environment.googleClientId,
        callback: (response: { credential: string }) => this.onGoogleCredential(response)
      });
      google.accounts.id.renderButton(this.googleBtnContainer.nativeElement, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        width: 360
      });
      return;
    }
    if (this.googleChargementTentatives < 40) {
      this.googleChargementTentatives++;
      setTimeout(() => this.initGoogle(), 250);
    }
  }

  /** Reçoit le jeton d'identité Google (JWT signé, jamais un mot de passe) et le fait vérifier
   *  côté serveur avant toute connexion — voir auth.controller.js#loginGoogle. */
  private onGoogleCredential(response: { credential: string }, majeur = false): void {
    this.erreur = '';
    this.chargement = true;
    this.authService.loginWithGoogle(response.credential, majeur).subscribe({
      next: () => {
        this.chargement = false;
        // Numéro obligatoire (voir register.component.ts) mais jamais fourni par Google : on le
        // demande avant de laisser entrer, plutôt qu'après — sinon rien ne garantit qu'un compte
        // Google finisse un jour par en avoir un.
        if (!this.authService.currentUser?.telephone) {
          this.ouvrirCompletionTelephoneGoogle();
          return;
        }
        this.redirigerApresConnexion();
      },
      error: (err: HttpErrorResponse) => {
        this.chargement = false;
        if (err.error?.code === 'AGE_A_CONFIRMER' && !majeur) {
          this.confirmerAge(response);
          return;
        }
        this.erreur = err.error?.message || 'Une erreur est survenue lors de la connexion avec Google.';
      }
    });
  }

  /** Premier accès avec Google : le compte n'est créé qu'après certification de l'âge. */
  private async confirmerAge(response: { credential: string }): Promise<void> {
    const certifie = await this.dialogue.confirmer({
      titre: 'Création de votre compte',
      message: 'Certifiez-vous avoir au moins 18 ans ? Les mineurs commandent par l’intermédiaire de leur représentant légal.',
      icone: 'fa-user-check',
      labelConfirmer: 'J’ai au moins 18 ans',
      labelAnnuler: 'Annuler'
    });
    if (certifie) this.onGoogleCredential(response, true);
  }

  togglePassword(): void {
    this.showPassword = !this.showPassword;
  }

  /** Validation légère côté client, permissive comme le backend (voir
   *  whatsapp.service.js#normaliserNumero) : numéro local tunisien à 8 chiffres, ou déjà au
   *  format international (avec ou sans "+"/"00" devant l'indicatif) — le serveur revalide et
   *  normalise de toute façon avant tout envoi. */
  private isValidTelephone(v: string): boolean {
    const chiffres = (v || '').replace(/[^\d]/g, '');
    return chiffres.length === 8 || (chiffres.length >= 9 && chiffres.length <= 15);
  }

  private isValidEmail(v: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  }

  /** Détecte la méthode d'après la forme de la saisie ("mot de passe oublié", champ unique) :
   *  un "@" → email, sinon on tente un numéro WhatsApp. Ni email ni téléphone reconnu → `null`. */
  private detecterMethodeForgot(v: string): 'email' | 'whatsapp' | null {
    const saisie = (v || '').trim();
    if (!saisie) return null;
    if (saisie.includes('@')) return this.isValidEmail(saisie) ? 'email' : null;
    return this.isValidTelephone(saisie) ? 'whatsapp' : null;
  }

  // ═══════════════════════════════════
  // CONNEXION
  // ═══════════════════════════════════
  login(): void {
    this.erreur = '';

    if (!this.identifiant || !this.motDePasse) {
      this.erreur = 'Veuillez saisir votre email (ou téléphone) et votre mot de passe.';
      return;
    }

    this.chargement = true;
    this.authService.login({ identifiant: this.identifiant, motDePasse: this.motDePasse }).subscribe({
      next: res => {
        this.chargement = false;
        if (res.otpRequired) {
          this.otpRequis  = true;
          this.otpSession = res.otpSession || '';
          this.otpCode    = '';
          this.otpErreur  = '';
          this.startOtpCooldown();
        } else {
          this.redirigerApresConnexion();
        }
      },
      error: (err: HttpErrorResponse) => {
        this.chargement = false;
        this.erreur = err.error?.message || 'Une erreur est survenue lors de la connexion.';
      }
    });
  }

  /** Retour à l'étape identifiant/mot de passe (avant l'envoi du code) */
  annulerOtpLogin(): void {
    this.otpRequis = false;
    // Le *ngIf sur le formulaire détruit/recrée le conteneur du bouton Google en repassant par
    // ici : il faut le re-rendre (le jeton précédemment initialisé par Google reste valable,
    // seul le DOM cible a changé) — après un tick pour laisser Angular re-render le formulaire.
    if (this.googleDisponible) setTimeout(() => this.initGoogle(), 0);
    this.otpCode   = '';
    this.otpErreur = '';
    this.stopOtpCooldown();
  }

  /** Vérifie le code OTP de connexion reçu par e-mail */
  verifierOtpLogin(): void {
    this.otpErreur = '';
    if (!/^\d{6}$/.test(this.otpCode)) {
      this.otpErreur = 'Le code doit contenir 6 chiffres.';
      return;
    }

    this.otpChargement = true;
    this.authService.verifierOtpConnexion(this.otpSession, this.otpCode).subscribe({
      next: () => {
        this.otpChargement = false;
        this.stopOtpCooldown();
        this.redirigerApresConnexion();
      },
      error: (err: HttpErrorResponse) => {
        this.otpChargement = false;
        this.otpErreur = err.error?.message || 'Code incorrect ou expiré.';
      }
    });
  }

  /** Redemande un code OTP de connexion (relance login() avec les mêmes identifiants) */
  renvoyerOtpLogin(): void {
    if (this.otpResendCooldown > 0) return;
    this.otpErreur = '';
    this.authService.login({ identifiant: this.identifiant, motDePasse: this.motDePasse }).subscribe({
      next: res => {
        if (res.otpRequired) {
          this.otpSession = res.otpSession || '';
          this.otpCode    = '';
          this.startOtpCooldown();
        }
      },
      error: (err: HttpErrorResponse) => {
        this.otpErreur = err.error?.message || "Erreur lors de l'envoi du code.";
      }
    });
  }

  private startOtpCooldown(): void {
    this.stopOtpCooldown();
    this.otpResendCooldown = 60;
    this.otpCooldownInterval = setInterval(() => {
      this.otpResendCooldown--;
      if (this.otpResendCooldown <= 0) this.stopOtpCooldown();
    }, 1000);
  }

  stopOtpCooldown(): void {
    if (this.otpCooldownInterval) {
      clearInterval(this.otpCooldownInterval);
      this.otpCooldownInterval = null;
    }
    this.otpResendCooldown = 0;
  }

  // ═══════════════════════════════════
  // MODALE MOT DE PASSE OUBLIÉ
  // ═══════════════════════════════════

  openForgotModal(): void {
    this.showForgotModal    = true;
    this.forgotStep         = 1;
    this.forgotMethod       = null;
    this.forgotIdentifiant        = '';
    this.forgotIdentifiantTouched = false;
    this.forgotError        = '';
    this.forgotLoading      = false;

    this.forgotOtpInput   = '';
    this.forgotOtpTouched = false;
    this.forgotOtpError   = '';
    this.forgotResetToken = '';

    this.forgotNewPassword           = '';
    this.forgotNewPasswordTouched    = false;
    this.forgotShowNewPassword       = false;
    this.forgotConfirmPassword       = '';
    this.forgotConfirmPasswordTouched = false;
    this.forgotResetError             = '';
    this.forgotResetLoading           = false;
    this.forgotResetSuccess           = false;

    this.stopForgotCooldown();
  }

  closeForgotModal(): void {
    this.showForgotModal = false;
    this.stopForgotCooldown();
  }

  onBackdropClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.closeForgotModal();
    }
  }

  // ── Étape 1 : identifiant (email OU numéro WhatsApp) ──
  get forgotIdentifiantError(): string {
    if (!this.forgotIdentifiantTouched) return '';
    if (!this.forgotIdentifiant.trim()) return 'Un email ou un numéro de téléphone est obligatoire.';
    if (!this.detecterMethodeForgot(this.forgotIdentifiant)) {
      return 'Veuillez saisir un email valide ou un numéro de téléphone valide (8 chiffres).';
    }
    return '';
  }

  get isForgotIdentifiantValid(): boolean {
    return !!this.detecterMethodeForgot(this.forgotIdentifiant);
  }

  /** true tant que la saisie ressemble à un email (contient "@") — pilote l'icône du champ,
   *  purement indicatif (la validation réelle passe par detecterMethodeForgot()). */
  get forgotIdentifiantEstEmail(): boolean {
    return this.forgotIdentifiant.includes('@');
  }

  onForgotIdentifiantBlur(): void { this.forgotIdentifiantTouched = true; }

  onSendForgotOtp(): void {
    this.forgotIdentifiantTouched = true;
    this.forgotError              = '';
    const methode = this.detecterMethodeForgot(this.forgotIdentifiant);
    if (!methode) return;

    this.forgotLoading = true;
    const envoi = methode === 'email'
      ? this.authService.demanderOtp(this.forgotIdentifiant.trim())
      : this.authService.demanderOtpWhatsapp(this.forgotIdentifiant.trim());

    envoi.subscribe(error => {
      this.forgotLoading = false;
      if (error) {
        this.forgotError = error;
        return;
      }
      this.forgotMethod     = methode;
      this.forgotStep       = 2;
      this.forgotOtpInput   = '';
      this.forgotOtpTouched = false;
      this.forgotOtpError   = '';
      this.startForgotCooldown();
    });
  }

  // ── Étape 2 : OTP ──
  get forgotOtpErrorMsg(): string {
    if (!this.forgotOtpTouched) return '';
    if (!this.forgotOtpInput.trim()) return 'Veuillez saisir le code reçu.';
    if (!/^\d{6}$/.test(this.forgotOtpInput)) return 'Le code doit contenir 6 chiffres.';
    return '';
  }

  onForgotOtpBlur(): void { this.forgotOtpTouched = true; }

  onVerifyForgotOtp(): void {
    this.forgotOtpTouched = true;
    this.forgotOtpError   = '';
    if (!/^\d{6}$/.test(this.forgotOtpInput)) return;

    this.forgotOtpVerifyLoading = true;
    const identifiant = this.forgotIdentifiant.trim();
    const verification = this.forgotMethod === 'email'
      ? this.authService.verifierOtp(identifiant, this.forgotOtpInput.trim())
      : this.authService.verifierOtpWhatsapp(identifiant, this.forgotOtpInput.trim());

    verification.subscribe(({ resetToken, error }) => {
      this.forgotOtpVerifyLoading = false;
      if (error || !resetToken) {
        this.forgotOtpError = error || 'Code incorrect ou expiré.';
        return;
      }
      this.forgotResetToken = resetToken;
      this.stopForgotCooldown();
      this.forgotStep = 3;
    });
  }

  resendForgotOtp(): void {
    if (this.forgotOtpResendCooldown > 0) return;
    const identifiant = this.forgotIdentifiant.trim();
    const envoi = this.forgotMethod === 'email'
      ? this.authService.demanderOtp(identifiant)
      : this.authService.demanderOtpWhatsapp(identifiant);

    envoi.subscribe(error => {
      if (error) { this.forgotOtpError = error; return; }
      this.forgotOtpInput   = '';
      this.forgotOtpTouched = false;
      this.forgotOtpError   = '';
      this.startForgotCooldown();
    });
  }

  // ── Étape 3 : nouveau mot de passe ──
  get forgotNewPasswordError(): string {
    if (!this.forgotNewPasswordTouched) return '';
    if (!this.forgotNewPassword) return 'Le mot de passe est obligatoire.';
    if (this.forgotNewPassword.length < 6) return 'Le mot de passe doit contenir au moins 6 caractères.';
    return '';
  }

  get forgotConfirmPasswordError(): string {
    if (!this.forgotConfirmPasswordTouched) return '';
    if (!this.forgotConfirmPassword) return 'Veuillez confirmer le mot de passe.';
    if (this.forgotConfirmPassword !== this.forgotNewPassword) return 'Les mots de passe ne correspondent pas.';
    return '';
  }

  get isForgotResetFormValid(): boolean {
    return this.forgotNewPassword.length >= 6 && this.forgotConfirmPassword === this.forgotNewPassword;
  }

  onForgotNewPasswordBlur(): void     { this.forgotNewPasswordTouched = true; }
  onForgotConfirmPasswordBlur(): void { this.forgotConfirmPasswordTouched = true; }
  toggleForgotNewPassword(): void     { this.forgotShowNewPassword = !this.forgotShowNewPassword; }

  onResetForgotPassword(): void {
    this.forgotNewPasswordTouched     = true;
    this.forgotConfirmPasswordTouched = true;
    this.forgotResetError             = '';
    if (!this.isForgotResetFormValid) return;

    this.forgotResetLoading = true;
    const reinitialisation = this.forgotMethod === 'email'
      ? this.authService.reinitialiserMotDePasse(this.forgotIdentifiant.trim(), this.forgotResetToken, this.forgotNewPassword)
      : this.authService.reinitialiserMotDePasseWhatsapp(this.forgotResetToken, this.forgotNewPassword);

    reinitialisation.subscribe(error => {
      this.forgotResetLoading = false;
      if (error) {
        this.forgotResetError = error;
        return;
      }
      this.forgotResetSuccess = true;
      setTimeout(() => this.closeForgotModal(), 2500);
    });
  }

  private startForgotCooldown(): void {
    this.stopForgotCooldown();
    this.forgotOtpResendCooldown = 60;
    this.forgotCooldownInterval = setInterval(() => {
      this.forgotOtpResendCooldown--;
      if (this.forgotOtpResendCooldown <= 0) this.stopForgotCooldown();
    }, 1000);
  }

  stopForgotCooldown(): void {
    if (this.forgotCooldownInterval) {
      clearInterval(this.forgotCooldownInterval);
      this.forgotCooldownInterval = null;
    }
    this.forgotOtpResendCooldown = 0;
  }

  // ═══════════════════════════════════
  // COMPLÉTION DU TÉLÉPHONE APRÈS "CONTINUER AVEC GOOGLE"
  // ═══════════════════════════════════

  private ouvrirCompletionTelephoneGoogle(): void {
    this.googlePhoneModalOuvert = true;
    this.googlePhoneValue = '';
    this.googlePhoneTouched = false;
    this.googlePhoneErreur = '';
  }

  get googlePhoneErreurAffichee(): string {
    if (!this.googlePhoneTouched) return '';
    if (!this.googlePhoneValue.trim()) return 'Le numéro de téléphone est obligatoire.';
    if (!/^[0-9]{8}$/.test(this.googlePhoneValue.trim())) return 'Numéro à 8 chiffres requis (ex : 22 345 678).';
    return '';
  }

  onGooglePhoneBlur(): void { this.googlePhoneTouched = true; }

  onGooglePhoneInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const chiffres = input.value.replace(/\D/g, '').slice(0, 8);
    this.googlePhoneValue = chiffres;
    input.value = chiffres;
  }

  /** Enregistre le numéro saisi via le profil (PUT /api/users/me, réutilisé tel quel avec le
   *  nom/e-mail déjà connus du compte Google) puis rejoint enfin l'espace demandé. */
  confirmerTelephoneGoogle(): void {
    this.googlePhoneTouched = true;
    this.googlePhoneErreur = '';
    if (this.googlePhoneErreurAffichee) return;

    const utilisateur = this.authService.currentUser;
    if (!utilisateur) return;

    this.googlePhoneChargement = true;
    this.userService
      .updateProfile({
        nom: utilisateur.nom,
        prenom: utilisateur.prenom || '',
        email: utilisateur.email,
        telephone: this.googlePhoneValue.trim()
      })
      .subscribe({
        next: () => {
          this.googlePhoneChargement = false;
          this.googlePhoneModalOuvert = false;
          this.authService.patchCurrentUser({ telephone: this.googlePhoneValue.trim() });
          this.redirigerApresConnexion();
        },
        error: (err: HttpErrorResponse) => {
          this.googlePhoneChargement = false;
          this.googlePhoneErreur = err.error?.message || "Erreur lors de l'enregistrement du numéro.";
        }
      });
  }

  /** Échappatoire : le compte Google est déjà créé/connecté à ce stade (jeton stocké) — annuler
   *  ici déconnecte proprement plutôt que de laisser une session à moitié complétée. */
  annulerCompletionTelephoneGoogle(): void {
    this.googlePhoneModalOuvert = false;
    this.authService.logout();
  }
}
