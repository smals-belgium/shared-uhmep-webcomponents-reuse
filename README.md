# shared-uhmep-webcomponents-reuse

Code shared between the UHMEP web component repositories (medication and referral).
It contains generic, product-independent building blocks that are copied out of the product repositories.

Product repositories pin a released version tag (for example `v0.1.0`).

## Contents

| Path             | Description                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| `src/auth`       | `AuthService` contract and the web component implementation `WcAuthService`, plus JWT helpers. |
| `src/alert`      | `app-alert` component, a wrapper around `mh-alert` from `@myhealth-belgium`.                   |
| `src/interfaces` | `AlertType` and `ResolvedError`.                                                               |
| `src/i18n`       | Shared translations (`fr_BE`, `nl_BE`) for the keys used by the shared components.             |

### Authentication service

`WcAuthService` needs the client id of the FHIR gateway. Provide it through the `FHIR_GATEWAY_CLIENT_ID` token:

```ts
providers: [
  {
    provide: FHIR_GATEWAY_CLIENT_ID,
    useFactory: () => inject(ConfigurationService).getEnvironmentVariable('fhirGatewayClientId'),
  },
  { provide: AuthService, useExisting: WcAuthService },
];
```

The `Discipline`, `OIDC` and `Role` values, and the `IdToken`, `AccessToken`, `ResourceAccess` and `UserProfile` types,
are owned by this repository (`src/auth/auth.models.ts`).

### Alert component

`app-alert` uses the translation keys `common.tryAgain` and `common.somethingWentWrong`.
Merge `src/i18n/fr_BE.json` and `src/i18n/nl_BE.json` into the translations of the consuming application.

## Development

Requires Node.js 22.

```bash
npm ci
npm run lint
npm test
npm run build
```

## Workflow

- Merges into `main` need a pull request and passing CI (lint, test, build, branch name check).
- The source branch name must start with a conventional-commit type:
  `feat/`, `fix/`, `perf/`, `docs/`, `test/`, `ci/`, `chore/`, `refactor/`, `style/` or `build/`.
- After each merge into `main`, the `Version tag` workflow tags a new version based on the source branch:

| Source branch                                                             | Version change | Example             |
| ------------------------------------------------------------------------- | -------------- | ------------------- |
| `feat/*`                                                                  | Minor          | `v0.1.0` → `v0.2.0` |
| `fix/*`, `perf/*`                                                         | Patch          | `v0.1.0` → `v0.1.1` |
| `docs/*`, `test/*`, `ci/*`, `chore/*`, `refactor/*`, `style/*`, `build/*` | No tag         | —                   |

The versioning starts at `v0.0.0`, which is the tag on the initial commit on `main`.

GitHub rulesets cannot restrict the source branch name of a pull request. The `Validate branch name` check does,
and it is a required status check on `main` in [`.github/rulesets/main-protection.json`](.github/rulesets/main-protection.json)
(import it under Settings → Rules → Rulesets).

## License

See [LICENSE.md](LICENSE.md) (Smals Web Components and Libraries, SWCL).
