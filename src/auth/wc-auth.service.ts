import { inject, Injectable } from '@angular/core';
import {
  BehaviorSubject,
  catchError,
  combineLatest,
  filter,
  first,
  Observable,
  of,
  shareReplay,
  switchMap,
} from 'rxjs';
import { map } from 'rxjs/operators';
import { AuthService } from './auth.service';
import { AccessToken, Discipline, IdToken, OIDC, ResourceAccess, Role, UserProfile } from './auth.models';
import {
  CLIENT_ID,
  ORGANIZATIONS_CLAIM_KEY,
  RESOURCE_ACCESS_CLAIM_KEY,
  USER_PROFILE_CLAIM_KEY,
} from './auth-constants';
import { FHIR_GATEWAY_CLIENT_ID } from './auth.tokens';
import { decodeJwtPayload } from './jwt';

@Injectable({ providedIn: 'root' })
export class WcAuthService extends AuthService {
  private _getAccessToken!: (audience?: string) => Promise<string | null>;
  private _getIdToken!: () => IdToken;

  private readonly ready$ = new BehaviorSubject<boolean>(false);
  private readonly exchangeToClientId = inject(FHIR_GATEWAY_CLIENT_ID);

  constructor() {
    super();
  }

  override init(getAccessToken: (audience?: string) => Promise<string | null>, getIdToken?: () => IdToken): void {
    this._getAccessToken = getAccessToken;

    if (getIdToken) {
      this._getIdToken = getIdToken;
    }
    this.ready$.next(true);
  }

  override getAccessToken(audience?: string): Observable<string | null> {
    return this.ready$.pipe(
      first(ready => ready),
      switchMap(() => this._getAccessToken(audience))
    );
  }

  override getClaims() {
    return this.getIdToken().pipe(
      map(token => (typeof token === 'string' ? this.decodeJwt<IdToken>(token) : token)),
      shareReplay(1)
    );
  }

  getResourceAccess(audience: string) {
    return this.getAccessToken(audience).pipe(
      filter(token => token !== null),
      map(token => this.decodeJwt<AccessToken>(token)),
      catchError(() => of(null))
    );
  }

  decodeJwt<T>(token: string): T {
    return decodeJwtPayload<T>(token);
  }

  private readonly isProfessional$ = combineLatest([
    this.getClaims(),
    this.getResourceAccess(this.exchangeToClientId),
  ]).pipe(
    map(([claims, access]) => {
      const isProfessional = this.userProfileHasProfessionalKey(claims?.userProfile, access?.resource_access);
      const isOrganization = this.userProfileHasOrganizationKey(claims?.userProfile, access?.resource_access);
      return isProfessional && !isOrganization;
    }),
    shareReplay(1)
  );

  private readonly isOrganizationAndNotActingForProfessional$ = combineLatest([
    this.getClaims(),
    this.getResourceAccess(this.exchangeToClientId),
  ]).pipe(
    map(([claims, access]) => {
      const isProfessional = this.userProfileHasProfessionalKey(claims?.userProfile, access?.resource_access);
      const isOrganization = this.userProfileHasOrganizationKey(claims?.userProfile, access?.resource_access);
      return !isProfessional && isOrganization;
    }),
    shareReplay(1)
  );

  private readonly isOrganizationAndActingForProfessional$ = combineLatest([
    this.getClaims(),
    this.getResourceAccess(this.exchangeToClientId),
  ]).pipe(
    map(([claims, access]) => {
      const isProfessional = this.userProfileHasProfessionalKey(claims?.userProfile, access?.resource_access);
      const isOrganization = this.userProfileHasOrganizationKey(claims?.userProfile, access?.resource_access);
      return isProfessional && isOrganization;
    }),
    shareReplay(1)
  );

  private readonly isOrganizationPossiblyActingForProfessional$ = combineLatest([
    this.getClaims(),
    this.getResourceAccess(this.exchangeToClientId),
  ]).pipe(
    map(([claims, access]) => this.userProfileHasOrganizationKey(claims?.userProfile, access?.resource_access)),
    shareReplay(1)
  );

  private readonly isPatient$ = this.getClaims().pipe(
    map(claims => !claims?.userProfile),
    shareReplay(1)
  );

  override isProfessional(): Observable<boolean> {
    return this.isProfessional$;
  }

  override isOrganization(): Observable<boolean> {
    return this.isOrganizationPossiblyActingForProfessional$;
  }

  override isOrganizationAndNotActingForProfessional(): Observable<boolean> {
    return this.isOrganizationAndNotActingForProfessional$;
  }

  override isOrganizationAndActingForProfessional(): Observable<boolean> {
    return this.isOrganizationAndActingForProfessional$;
  }

  override isPatient(): Observable<boolean> {
    return this.isPatient$;
  }

  override discipline(): Observable<Discipline> {
    return this.getClaims().pipe(
      map(claims => {
        const keys = claims?.[USER_PROFILE_CLAIM_KEY]
          ? Object.keys(claims?.[USER_PROFILE_CLAIM_KEY]).map(k => k.toLowerCase())
          : [];
        const match = Object.values(Discipline).find(discipline => keys.includes(discipline.toLowerCase()));
        return match ?? Discipline.Patient;
      })
    );
  }

  override role() {
    return this.getResourceAccess(this.exchangeToClientId).pipe(
      map(accessToken => {
        const roles = accessToken?.[RESOURCE_ACCESS_CLAIM_KEY]?.[CLIENT_ID]?.roles ?? [];
        const match = Object.values(Role).find(role => roles.includes(role.toLowerCase()));
        return (match as Role) ?? '';
      })
    );
  }

  override oidc(): Observable<OIDC | null> {
    return this.getClaims().pipe(
      map(claims => {
        const organizations = claims?.[USER_PROFILE_CLAIM_KEY]?.[ORGANIZATIONS_CLAIM_KEY];

        const keys = Array.isArray(organizations)
          ? organizations.flatMap(org => Object.keys(org)).map(k => k.toLowerCase())
          : [];

        const match = Object.values(OIDC).find(oidc => keys.includes(oidc.toLowerCase()));
        return match ?? null;
      })
    );
  }

  private getIdToken(): Observable<IdToken | string | null> {
    return this.ready$.pipe(
      first(ready => ready),
      switchMap(async () => (typeof this._getIdToken === 'function' ? this._getIdToken() : this._getAccessToken()))
    );
  }

  private userProfileHasProfessionalKey(userProfile?: UserProfile, resourceAccess?: ResourceAccess): boolean {
    if (userProfile) {
      return Object.values(Discipline).some(discipline => Object.hasOwn(userProfile, discipline.toLowerCase()));
    }

    if (resourceAccess) {
      const roles = resourceAccess[CLIENT_ID].roles;
      return Array.isArray(roles) && roles.includes('admin');
    }

    return false;
  }

  private userProfileHasOrganizationKey(userProfile?: UserProfile, resourceAccess?: ResourceAccess): boolean {
    if (userProfile) {
      const organizations = userProfile?.[ORGANIZATIONS_CLAIM_KEY];

      if ((organizations?.length ?? 0) > 0) return true;
    }

    if (resourceAccess) {
      const roles = resourceAccess[CLIENT_ID].roles;
      return Array.isArray(roles) && roles.includes('organization');
    }

    return false;
  }

  override getConnectedOrganizationNihii(): Observable<string | undefined> {
    return combineLatest([this.getClaims(), this.oidc()]).pipe(
      map(([claims, oidc]) => {
        if (!claims || !oidc) {
          return undefined;
        }
        return claims.userProfile?.organizations?.[0]?.[oidc]?.nihii;
      })
    );
  }
}
