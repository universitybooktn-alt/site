import {
  Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, OnInit, Output, ViewChild
} from '@angular/core';
import { DocumentsService } from '../../services/documents.service';
import { AuthService } from '../../services/auth.service';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist/types/src/display/api';

/**
 * Lecteur en ligne d'un document en lecture seule : le PDF est dessiné page par page sur un
 * canvas, sans bouton de téléchargement ni d'impression.
 *
 * Contre la copie :
 *  - chaque page porte le nom et l'e-mail du lecteur en filigrane, fondu dans l'image : une
 *    capture ou une photo désigne son auteur ;
 *  - la page est masquée dès que la fenêtre perd le focus (la plupart des outils de capture) ou
 *    qu'une touche de capture est utilisée.
 * Un navigateur ne peut pas interdire les captures d'écran (téléphone, touche système, appareil
 * photo), ni empêcher un utilisateur averti de récupérer le fichier reçu.
 */
@Component({
  selector: 'app-lecteur-pdf',
  templateUrl: './lecteur-pdf.component.html',
  styleUrls: ['./lecteur-pdf.component.css']
})
export class LecteurPdfComponent implements OnInit, OnDestroy {
  @Input() documentId = '';
  @Input() titre = '';
  @Input() numeroCommande = '';
  @Output() fermer = new EventEmitter<void>();

  @ViewChild('toile', { static: true }) toile!: ElementRef<HTMLCanvasElement>;
  @ViewChild('zone', { static: true }) zone!: ElementRef<HTMLDivElement>;

  chargement = true;
  erreur = '';
  page = 1;
  nbPages = 0;
  zoom = 1;
  /** Page cachée après une perte de focus ou une touche de capture ; un clic la réaffiche. */
  masque = false;

  private pdf?: PDFDocumentProxy;
  private rendu?: RenderTask;
  private detruit = false;
  private delaiRedimensionnement?: ReturnType<typeof setTimeout>;

  constructor(private documentsService: DocumentsService, private authService: AuthService) {}

  ngOnInit(): void {
    document.body.classList.add('ub-no-scroll');
    this.documentsService.lire(this.documentId).subscribe({
      next: octets => this.ouvrir(octets),
      error: err => {
        this.chargement = false;
        this.erreur = this.messageErreur(err);
      }
    });
  }

  ngOnDestroy(): void {
    this.detruit = true;
    document.body.classList.remove('ub-no-scroll');
    clearTimeout(this.delaiRedimensionnement);
    this.rendu?.cancel();
    this.pdf?.destroy();
  }

  private async ouvrir(octets: ArrayBuffer): Promise<void> {
    try {
      // Chargé à la demande : la bibliothèque n'alourdit pas le reste du site.
      const module: any = await import('pdfjs-dist');
      const pdfjs = module.getDocument ? module : module.default;
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('assets/pdfjs/pdf.worker.min.js', document.baseURI).href;
      // isEvalSupported: false — un PDF ne peut pas faire exécuter de code (CVE-2024-4367).
      const pdf: PDFDocumentProxy = await pdfjs.getDocument({ data: new Uint8Array(octets), isEvalSupported: false }).promise;
      if (this.detruit) { pdf.destroy(); return; }
      this.pdf = pdf;
      this.nbPages = pdf.numPages;
      this.chargement = false;
      await this.afficher();
    } catch {
      this.chargement = false;
      this.erreur = 'Impossible d’afficher ce document.';
    }
  }

  private async afficher(): Promise<void> {
    if (!this.pdf) return;
    this.rendu?.cancel();
    const numero = this.page;
    const page = await this.pdf.getPage(numero);
    if (this.detruit || numero !== this.page) return;

    // Échelle 1 = la page occupe la largeur disponible (plafonnée sur grand écran).
    const largeur = Math.min(this.zone.nativeElement.clientWidth - 24, 900);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: (largeur / base.width) * this.zoom });
    const densite = Math.min(window.devicePixelRatio || 1, 2);
    // Page dessinée à part puis affichée avec son filigrane : elle n'apparaît jamais sans lui.
    const brouillon = document.createElement('canvas');
    brouillon.width = Math.floor(viewport.width * densite);
    brouillon.height = Math.floor(viewport.height * densite);

    this.rendu = page.render({
      canvasContext: brouillon.getContext('2d')!,
      viewport,
      transform: densite === 1 ? undefined : [densite, 0, 0, densite, 0, 0]
    });
    try {
      await this.rendu.promise;
    } catch (e: any) {
      if (e?.name !== 'RenderingCancelledException') this.erreur = 'Impossible d’afficher cette page.';
      return;
    }
    if (this.detruit || numero !== this.page) return;
    this.filigraner(brouillon);
    const canvas = this.toile.nativeElement;
    canvas.width = brouillon.width;
    canvas.height = brouillon.height;
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;
    canvas.getContext('2d')!.drawImage(brouillon, 0, 0);
  }

  /** Identité du lecteur répétée en diagonale sur toute la page. */
  private filigraner(canvas: HTMLCanvasElement): void {
    const u = this.authService.currentUser;
    const nom = [u?.prenom, u?.nom].filter(Boolean).join(' ');
    const lignes = [
      [nom, u?.email].filter(Boolean).join(' · '),
      ['Copie personnelle', this.numeroCommande, new Date().toLocaleDateString('fr-FR')].filter(Boolean).join(' · ')
    ];
    const ctx = canvas.getContext('2d')!;
    const taille = Math.max(12, Math.round(canvas.width / 42));
    ctx.save();
    ctx.font = `600 ${taille}px sans-serif`;
    ctx.fillStyle = 'rgba(140, 36, 51, 0.17)';
    ctx.textAlign = 'center';
    const pasX = Math.max(...lignes.map(l => ctx.measureText(l).width)) + taille * 4;
    const pasY = taille * 9;
    const portee = Math.hypot(canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(-Math.PI / 6);
    for (let y = -portee / 2, rang = 0; y <= portee / 2; y += pasY, rang++) {
      for (let x = -portee / 2 - (rang % 2) * pasX / 2; x <= portee / 2 + pasX; x += pasX) {
        lignes.forEach((ligne, i) => ctx.fillText(ligne, x, y + i * taille * 1.4));
      }
    }
    ctx.restore();
  }

  aller(numero: number | string): void {
    const n = Math.min(this.nbPages, Math.max(1, Math.round(Number(numero)) || 1));
    if (n === this.page) return;
    this.page = n;
    this.zone.nativeElement.scrollTop = 0;
    this.afficher();
  }

  zoomer(delta: number): void {
    this.zoom = Math.min(3, Math.max(0.5, Math.round((this.zoom + delta) * 100) / 100));
    this.afficher();
  }

  @HostListener('window:resize')
  surRedimensionnement(): void {
    clearTimeout(this.delaiRedimensionnement);
    this.delaiRedimensionnement = setTimeout(() => this.afficher(), 200);
  }

  // ── Protection contre la copie ──────────────────────────────────────────
  @HostListener('window:blur')
  masquer(): void {
    this.masque = true;
  }

  @HostListener('document:visibilitychange')
  surVisibilite(): void {
    if (document.visibilityState !== 'visible') this.masquer();
  }

  reprendre(): void {
    this.masque = false;
  }

  /** La touche « Impr. écran » n'est souvent signalée qu'au relâchement : on vide alors le
   *  presse-papiers, quand le navigateur le permet. */
  @HostListener('document:keyup', ['$event'])
  surToucheRelachee(e: KeyboardEvent): void {
    if (e.key !== 'PrintScreen') return;
    this.masquer();
    navigator.clipboard?.writeText('').catch(() => {});
  }

  @HostListener('document:copy', ['$event'])
  @HostListener('document:cut', ['$event'])
  @HostListener('document:dragstart', ['$event'])
  @HostListener('window:beforeprint', ['$event'])
  bloquer(e: Event): void {
    e.preventDefault();
    if (e.type === 'beforeprint') this.masquer();
  }

  @HostListener('document:keydown', ['$event'])
  surTouche(e: KeyboardEvent): void {
    // Touches de capture : « Impr. écran » et la touche Windows / Commande (Win+Maj+S, ⌘⇧4…).
    if (e.key === 'PrintScreen' || e.key === 'Meta' || e.key === 'OS' || e.metaKey) this.masquer();
    // Enregistrer / imprimer / copier désactivés pendant la lecture.
    if ((e.ctrlKey || e.metaKey) && ['s', 'p', 'c'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape') this.fermer.emit();
    else if (e.key === 'ArrowRight') this.aller(this.page + 1);
    else if (e.key === 'ArrowLeft') this.aller(this.page - 1);
  }

  /** La réponse est demandée en binaire : le message d'erreur du serveur est à décoder. */
  private messageErreur(err: any): string {
    try {
      return JSON.parse(new TextDecoder().decode(err.error)).message || 'Impossible d’ouvrir ce document.';
    } catch {
      return 'Impossible d’ouvrir ce document.';
    }
  }
}
