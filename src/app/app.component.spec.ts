import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';
import { moduleDeTest } from './testing/module-de-test';

describe('AppComponent', () => {
  beforeEach(() => TestBed.configureTestingModule(moduleDeTest(AppComponent)));

  it('should create the app', () => {
    expect(TestBed.createComponent(AppComponent).componentInstance).toBeTruthy();
  });

  it('affiche l’en-tête et le pied de page publics', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('app-header')).not.toBeNull();
    expect(page.querySelector('app-footer')).not.toBeNull();
    expect(page.querySelector('router-outlet')).not.toBeNull();
  });
});
