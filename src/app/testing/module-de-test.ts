import { NO_ERRORS_SCHEMA, Type } from '@angular/core';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { TranslateModule } from '@ngx-translate/core';
import { LibelleTndPipe, TndPipe } from '../shared/prix.pipes';

/** Environnement commun des tests de composants : routeur, HTTP simulé, formulaires, traductions
 *  et pipes de prix. Les sous-composants non déclarés sont ignorés. */
export function moduleDeTest(...declarations: Type<unknown>[]) {
  return {
    imports: [RouterTestingModule, HttpClientTestingModule, FormsModule, ReactiveFormsModule, TranslateModule.forRoot()],
    declarations: [...declarations, TndPipe, LibelleTndPipe],
    schemas: [NO_ERRORS_SCHEMA]
  };
}
