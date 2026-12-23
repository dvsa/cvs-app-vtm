[![CI](https://github.com/dvsa/cvs-app-vtm/actions/workflows/ci.yml/badge.svg)](https://github.com/dvsa/cvs-app-vtm/actions/workflows/ci.yml)

# cvs-app-vtm

Vehicle Test Management (VTM): the Angular frontend DVSA staff use to create and amend technical records and test results.

## Tech stack

- [Angular](https://angular.dev) with [NgRx](https://ngrx.io) (store, effects, entity, router-store)
- [GOV.UK Frontend](https://frontend.design-system.service.gov.uk/) for styling
- Azure AD SSO via MSAL
- [Vitest](https://vitest.dev) for unit tests, [Biome](https://biomejs.dev) for linting
- [Bun](https://bun.sh) (installed as a dev dependency) runs the env and utility scripts

## Getting started

### Prerequisites

- Node and npm versions from [`.nvmrc`](.nvmrc) / `engines` in [`package.json`](package.json)
- [git-secrets](https://github.com/awslabs/git-secrets) (used by the pre-commit hook)

### Setup

1. `npm install`
2. Copy [`.env.example`](.env.example) to `.env` and fill in the Azure SSO and API values
3. `npm start`, then open http://localhost:4200

`npm start` runs [`setenv.ts`](setenv.ts), which writes `.env` values to `src/environments/environment.deploy.ts`, then runs `ng serve`.

Other env files (e.g. `.env.dev1`) can be used via `npm run start:dev1` / `start:dev2`. Run `npm run` for all scripts.

## Common commands

| Command                | Purpose                                       |
| ---------------------- | --------------------------------------------- |
| `npm start`            | Serve locally with live reload                |
| `npm run build`        | Production-style build                        |
| `npm test`             | Run tests once with coverage                  |
| `npm run test:watch`   | Run tests in watch mode                       |
| `npm run lint`         | Lint with Biome (`lint:fix` to auto-fix)      |
| `npm run format:check` | Check HTML/SCSS formatting (`format` to fix)  |

## Testing

- End-to-end tests live in the `cvs-vtm-automation` (Playwright) repo and can be triggered from the CD workflow.
- Test files share one environment (`isolate: false`) for speed. `test-providers.ts` refreshes each `MockStore` and resets selector overrides, but it does **not** undo mutations to imported state fixtures. Never mutate exported initial state: copy every nested object you change, or use `structuredClone` in `beforeEach`.

## Debugging

Use the `Launch Chrome` VS Code debug configuration. It runs `ng serve` and opens Chrome; the page refreshes once the build finishes. Breakpoints set in VS Code are hit in that instance.

## Architecture

Feature-based Angular app with Redux-style state (NgRx):

- **Feature slices, lazy loaded.** Each routed area in `features/` has its own `*.routes.ts` and is loaded on demand via `loadChildren` / `loadComponent`. Route guards (auth, role, feature flag) and resolvers sit on the routes.
- **Standalone components.** Components declare their own `imports` and mostly use `inject()`, signals (`input()`/`output()`) and `OnPush`. `NgModule`s remain only for routing, interceptors and NgRx state registration.
- **Smart / presentational split.** Feature components select state from the store and call services. Components in `components/` are generic and driven purely by inputs and outputs.
- **NgRx per domain.** Each folder in `store/` holds actions, reducer, selectors and effects. Effects call HTTP services; components never call the API directly.
- **Metadata-driven forms.** Forms are described as `FormNode` trees (`forms/templates`) and rendered by the dynamic form components in `forms/components`. Larger record sections live in `forms/custom-sections`, each with view, edit and summary variants.

```
src/app/
  components/   generic, reusable UI (button, tag, pagination, ...)
  core/         app shell (header, footer, spinner, error pages)
  features/     lazy-loaded routed areas (search, tech-record, test-records, ...)
  forms/        form components, FormNode templates, validators, record sections
  store/        NgRx state, one folder per domain
  services/     HTTP and business logic
  guards/ interceptors/ resolvers/ pipes/ directives/ utils/ models/
```

## Contributing

- Business and technical documentation lives in [`docs/`](docs/index.md), built with docmd (`cd docs && npm install && npm start`). Update it in the same PR as any behaviour change.
- Code conventions (structure, Angular/NgRx patterns, forms, testing) are documented in [AGENTS.md](AGENTS.md). Read it before contributing. AI coding agents use it too, via [CLAUDE.md](CLAUDE.md).
- Branch from `develop` and open PRs against it. CI also runs on `release/**` branches.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org) (enforced by commitlint). Include the Jira ticket, e.g. `fix(CB2-12345): ...`.
- Pre-commit hooks (Husky) run lint-staged and git-secrets.
- CI (`ci.yml`) runs lint, format check, tests with coverage and a production build. Run these locally before pushing.
- Pushes to `develop` deploy automatically; other environments are deployed manually via the CD workflow (`cd.yml`).

## Licence

[MIT](LICENSE)
