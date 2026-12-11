import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CLIENT_ID } from './auth-constants';
import { Discipline, IdToken, OIDC, Role } from './auth.models';
import { FHIR_GATEWAY_CLIENT_ID } from './auth.tokens';
import { WcAuthService } from './wc-auth.service';

const GATEWAY_CLIENT_ID = 'fhir-gateway';

function jwt(payload: object): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
  return `${encode({ alg: 'none' })}.${encode(payload)}.signature`;
}

function accessTokenWithRoles(...roles: string[]): string {
  return jwt({ iss: 'issuer', resource_access: { [CLIENT_ID]: { roles } } });
}

function idToken(userProfile: object): IdToken {
  return { userProfile } as IdToken;
}

function createService(options: { idToken?: IdToken | string; accessToken?: string } = {}) {
  const getAccessToken = jest.fn().mockResolvedValue(options.accessToken ?? accessTokenWithRoles());
  const service = TestBed.inject(WcAuthService);
  service.init(getAccessToken, options.idToken ? () => options.idToken as IdToken : undefined);
  return { service, getAccessToken };
}

describe('WcAuthService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: FHIR_GATEWAY_CLIENT_ID, useValue: GATEWAY_CLIENT_ID }] });
  });

  describe('getAccessToken', () => {
    it('shouldWaitForInit_whenServiceIsNotInitialisedYet', async () => {
      const service = TestBed.inject(WcAuthService);
      const getAccessToken = jest.fn().mockResolvedValue('token');

      const pending = firstValueFrom(service.getAccessToken('audience'));
      expect(getAccessToken).not.toHaveBeenCalled();

      service.init(getAccessToken);

      await expect(pending).resolves.toBe('token');
      expect(getAccessToken).toHaveBeenCalledWith('audience');
    });
  });

  describe('getClaims', () => {
    it('shouldReturnIdToken_whenIdTokenProviderIsGiven', async () => {
      const claims = idToken({ physician: { recognised: true, nihii11: '12345678901' } });
      const { service } = createService({ idToken: claims });

      await expect(firstValueFrom(service.getClaims())).resolves.toBe(claims);
    });

    it('shouldDecodeAccessToken_whenNoIdTokenProviderIsGiven', async () => {
      const token = jwt({ userProfile: { nurse: { recognised: true, nihii11: '1' } } });
      const { service } = createService({ accessToken: token });

      await expect(firstValueFrom(service.getClaims())).resolves.toEqual({
        userProfile: { nurse: { recognised: true, nihii11: '1' } },
      });
    });
  });

  describe('discipline', () => {
    it('shouldReturnMatchingDiscipline_whenUserProfileContainsDisciplineKey', async () => {
      const { service } = createService({ idToken: idToken({ pharmacist: { recognised: true, nihii11: '1' } }) });

      await expect(firstValueFrom(service.discipline())).resolves.toBe(Discipline.Pharmacist);
    });

    it('shouldReturnPatient_whenUserProfileHasNoDisciplineKey', async () => {
      const { service } = createService({ idToken: idToken({ ssin: '123' }) });

      await expect(firstValueFrom(service.discipline())).resolves.toBe(Discipline.Patient);
    });
  });

  describe('role', () => {
    it('shouldReturnRoleFromAccessToken_whenRoleIsKnown', async () => {
      const { service, getAccessToken } = createService({
        idToken: idToken({ ssin: '123' }),
        accessToken: accessTokenWithRoles('prescriber'),
      });

      await expect(firstValueFrom(service.role())).resolves.toBe(Role.Prescriber);
      expect(getAccessToken).toHaveBeenCalledWith(GATEWAY_CLIENT_ID);
    });

    it('shouldReturnEmptyString_whenNoKnownRoleIsPresent', async () => {
      const { service } = createService({
        idToken: idToken({ ssin: '123' }),
        accessToken: accessTokenWithRoles('unknown'),
      });

      await expect(firstValueFrom(service.role())).resolves.toBe('');
    });
  });

  describe('oidc and connected organization', () => {
    const organizationProfile = {
      physician: { recognised: true, nihii11: '1' },
      organizations: [{ hospital: { nihii: '71000000', name: 'Hospital' } }],
    };

    it('shouldReturnOidcAndNihii_whenUserActsForOrganization', async () => {
      const { service } = createService({ idToken: idToken(organizationProfile) });

      await expect(firstValueFrom(service.oidc())).resolves.toBe(OIDC.Hospital);
      await expect(firstValueFrom(service.getConnectedOrganizationNihii())).resolves.toBe('71000000');
    });

    it('shouldResolveNihiiFromSameEntryAsOidc_whenMultipleOrganizationsAreGiven', async () => {
      const { service } = createService({
        idToken: idToken({
          organizations: [{ other: { nihii: 'wrong' } }, { [OIDC.Hospital]: { nihii: 'right' } }],
        }),
      });

      await expect(firstValueFrom(service.getConnectedOrganizationNihii())).resolves.toBe('right');
    });
    it('shouldReturnNullAndUndefined_whenUserHasNoOrganization', async () => {
      const { service } = createService({ idToken: idToken({ physician: { recognised: true, nihii11: '1' } }) });

      await expect(firstValueFrom(service.oidc())).resolves.toBeNull();
      await expect(firstValueFrom(service.getConnectedOrganizationNihii())).resolves.toBeUndefined();
    });
  });

  describe('user type', () => {
    const professional = { physician: { recognised: true, nihii11: '1' } };
    const organization = { organizations: [{ hospital: { nihii: '71000000' } }] };

    it('shouldBeProfessionalOnly_whenProfileHasDisciplineAndNoOrganization', async () => {
      const { service } = createService({ idToken: idToken(professional) });

      await expect(firstValueFrom(service.isProfessional())).resolves.toBe(true);
      await expect(firstValueFrom(service.isOrganization())).resolves.toBe(false);
      await expect(firstValueFrom(service.isOrganizationAndNotActingForProfessional())).resolves.toBe(false);
      await expect(firstValueFrom(service.isOrganizationAndActingForProfessional())).resolves.toBe(false);
      await expect(firstValueFrom(service.isPatient())).resolves.toBe(false);
    });

    it('shouldBeOrganizationNotActingForProfessional_whenProfileHasOnlyOrganization', async () => {
      const { service } = createService({ idToken: idToken(organization) });

      await expect(firstValueFrom(service.isProfessional())).resolves.toBe(false);
      await expect(firstValueFrom(service.isOrganization())).resolves.toBe(true);
      await expect(firstValueFrom(service.isOrganizationAndNotActingForProfessional())).resolves.toBe(true);
      await expect(firstValueFrom(service.isOrganizationAndActingForProfessional())).resolves.toBe(false);
    });

    it('shouldBeOrganizationActingForProfessional_whenProfileHasDisciplineAndOrganization', async () => {
      const { service } = createService({ idToken: idToken({ ...professional, ...organization }) });

      await expect(firstValueFrom(service.isProfessional())).resolves.toBe(false);
      await expect(firstValueFrom(service.isOrganization())).resolves.toBe(true);
      await expect(firstValueFrom(service.isOrganizationAndActingForProfessional())).resolves.toBe(true);
    });

    it('shouldBePatient_whenIdTokenHasNoUserProfile', async () => {
      const { service } = createService({ idToken: {} as IdToken });

      await expect(firstValueFrom(service.isPatient())).resolves.toBe(true);
    });

    it('shouldFallBackToResourceAccessRoles_whenIdTokenHasNoUserProfile', async () => {
      const { service } = createService({
        idToken: {} as IdToken,
        accessToken: accessTokenWithRoles('admin', 'organization'),
      });

      await expect(firstValueFrom(service.isOrganization())).resolves.toBe(true);
      await expect(firstValueFrom(service.isOrganizationAndActingForProfessional())).resolves.toBe(true);
    });

    it('shouldStillClassify_whenGatewayTokenIsNull', async () => {
      const service = TestBed.inject(WcAuthService);
      service.init(jest.fn().mockResolvedValue(null), () => idToken({ nurse: { recognised: true, nihii11: '1' } }));

      await expect(firstValueFrom(service.isProfessional())).resolves.toBe(true);
      await expect(firstValueFrom(service.isOrganization())).resolves.toBe(false);
    });

    it('shouldNotThrow_whenResourceAccessHasNoEntryForClient', async () => {
      const token = jwt({ resource_access: { other: { roles: ['admin'] } } });
      const { service } = createService({ idToken: {} as IdToken, accessToken: token });

      await expect(firstValueFrom(service.isProfessional())).resolves.toBe(false);
      await expect(firstValueFrom(service.isOrganization())).resolves.toBe(false);
    });

    it('shouldNotReplayPreviousClassification_whenSubscribingRightAfterInitIsCalledAgain', async () => {
      const { service } = createService({ idToken: idToken({ nurse: { recognised: true, nihii11: '1' } }) });
      await expect(firstValueFrom(service.isProfessional())).resolves.toBe(true);

      service.init(jest.fn().mockResolvedValue(accessTokenWithRoles()), () => idToken({ hospital: {} }));
      const afterSwitch = firstValueFrom(service.isProfessional());

      await expect(afterSwitch).resolves.toBe(false);
    });

    it('shouldComplete_whenInitIsCalledAgainAfterSubscribing', async () => {
      const { service } = createService({ idToken: idToken({ nurse: { recognised: true, nihii11: '1' } }) });
      const emissions: boolean[] = [];
      let completed = false;
      service.isOrganization().subscribe({ next: value => emissions.push(value), complete: () => (completed = true) });
      await Promise.resolve();
      await new Promise(resolve => setTimeout(resolve));

      service.init(jest.fn().mockResolvedValue(accessTokenWithRoles()), () => idToken({ organizations: [{}] }));
      await new Promise(resolve => setTimeout(resolve));

      expect(emissions).toEqual([false]);
      expect(completed).toBe(true);
    });
  });

  describe('getResourceAccess', () => {
    it('shouldEmitNull_whenAccessTokenCannotBeDecoded', async () => {
      const { service } = createService({ accessToken: 'garbage' });

      await expect(firstValueFrom(service.getResourceAccess(GATEWAY_CLIENT_ID))).resolves.toBeNull();
    });
  });
});
