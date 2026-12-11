import { inject, Injectable } from '@angular/core';
import {
  BehaviorSubject,
  catchError,
  combineLatest,
  defer,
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

interface AuthContext {
  getAccessToken: (audience?: string) => Promise<string | null>;
  getIdToken?: () => IdToken;
}

interface Classification {
  isProfessional: boolean;
  isOrganization: boolean;
}

@Injectable({ providedIn: 'root' })
export class WcAuthService extends AuthService {
  private readonly context$ = new BehaviorSubject<AuthContext | null>(null);
  private readonly exchangeToClientId = inject(FHIR_GATEWAY_CLIENT_ID);

  constructor() {
    super();
  }

  override init(getAccessToken: (audience?: string) => Promise<string | null>, getIdToken?: () => IdToken): void {
    this.context$.next({ getAccessToken, getIdToken });
  }

  override getAccessToken(audience?: string): Observable<string | null> {
    return this.currentContext().pipe(switchMap(context => context.getAccessToken(audience)));
  }

  override getClaims() {
    return this.currentContext().pipe(switchMap(context => this.claimsOf(context)));
  }

  getResourceAccess(audience: string) {
    return this.currentContext().pipe(switchMap(context => this.resourceAccessOf(context, audience)));
  }

  decodeJwt<T>(token: string): T {
    return decodeJwtPayload<T>(token);
  }

  private readonly classification$: Observable<Classification> = this.context$.pipe(
    filter(context => context !== null),
    switchMap(context =>
      combineLatest([this.claimsOf(context), this.resourceAccessOf(context, this.exchangeToClientId)]).pipe(
        map(([claims, access]) => ({
          isProfessional: this.userProfileHasProfessionalKey(claims?.userProfile, access?.resource_access),
          isOrganization: this.userProfileHasOrganizationKey(claims?.userProfile, access?.resource_access),
        }))
      )
    ),
    shareReplay(1)
  );

  private readonly isPatient$ = this.context$.pipe(
    filter(context => context !== null),
    switchMap(context => this.claimsOf(context)),
    map(claims => !claims?.userProfile),
    shareReplay(1)
  );

  private readonly isProfessional$ = this.classification$.pipe(
    map(({ isProfessional, isOrganization }) => isProfessional && !isOrganization)
  );

  private readonly isOrganizationAndNotActingForProfessional$ = this.classification$.pipe(
    map(({ isProfessional, isOrganization }) => !isProfessional && isOrganization)
  );

  private readonly isOrganizationAndActingForProfessional$ = this.classification$.pipe(
    map(({ isProfessional, isOrganization }) => isProfessional && isOrganization)
  );

  private readonly isOrganizationPossiblyActingForProfessional$ = this.classification$.pipe(
    map(({ isOrganization }) => isOrganization)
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
    return this.getClaims().pipe(map(claims => this.findOrganization(claims)?.oidc ?? null));
  }

  private currentContext(): Observable<AuthContext> {
    return this.context$.pipe(
      first(context => context !== null),
      map(context => context as AuthContext)
    );
  }

  private claimsOf(context: AuthContext): Observable<IdToken | null> {
    return defer(async () =>
      typeof context.getIdToken === 'function' ? context.getIdToken() : context.getAccessToken()
    ).pipe(map(token => (typeof token === 'string' ? this.decodeJwt<IdToken>(token) : token)));
  }

  private resourceAccessOf(context: AuthContext, audience: string): Observable<AccessToken | null> {
    return defer(() => context.getAccessToken(audience)).pipe(
      map(token => (token === null ? null : this.decodeJwt<AccessToken>(token))),
      catchError(() => of(null))
    );
  }

  private findOrganization(claims: IdToken | null): { oidc: OIDC; nihii: string | undefined } | undefined {
    const organizations = claims?.[USER_PROFILE_CLAIM_KEY]?.[ORGANIZATIONS_CLAIM_KEY];
    if (!Array.isArray(organizations)) {
      return undefined;
    }

    for (const oidc of Object.values(OIDC)) {
      for (const organization of organizations) {
        const key = Object.keys(organization).find(k => k.toLowerCase() === oidc.toLowerCase());
        if (key) {
          return { oidc, nihii: (organization as Record<string, { nihii?: string } | undefined>)[key]?.nihii };
        }
      }
    }
    return undefined;
  }

  private userProfileHasProfessionalKey(userProfile?: UserProfile, resourceAccess?: ResourceAccess): boolean {
    if (userProfile) {
      return Object.values(Discipline).some(discipline => Object.hasOwn(userProfile, discipline.toLowerCase()));
    }

    if (resourceAccess) {
      const roles = resourceAccess[CLIENT_ID]?.roles;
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
      const roles = resourceAccess[CLIENT_ID]?.roles;
      return Array.isArray(roles) && roles.includes('organization');
    }

    return false;
  }

  override getConnectedOrganizationNihii(): Observable<string | undefined> {
    return this.getClaims().pipe(map(claims => this.findOrganization(claims)?.nihii));
  }
}
