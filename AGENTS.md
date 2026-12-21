# AGENTS.md

Guide to the conventions in this repo, for AI coding agents and new developers. `README.md` covers setup and gives an architecture overview. This file covers how the code is written.

This file is laid out the same way as `AGENTS.md` in `cvs-app-mobile`. The two frontends are being brought onto the same conventions, so when you pick a pattern for new code, prefer one that both apps already share (see [Shared CVS frontend conventions](#shared-cvs-frontend-conventions)).

## What this is

VTM (Vehicle Testing Management) is an Angular **web app**. DVSA staff use it to create and amend technical records and test results. It is part of the CVS suite. Backend types come from `@dvsa/cvs-type-definitions`. The UI is built on **GOV.UK Frontend** and must meet GOV.UK accessibility standards.

## Stack

| Area | Choice |
|---|---|
| Framework | Angular 22: standalone components, provider functions (not NgModules), signals, `inject()`, `@Service()`, `OnPush` |
| UI | GOV.UK Frontend 4 (`govuk-*` classes and SCSS mixins), `accessible-autocomplete` |
| Auth | Azure AD via MSAL (`@azure/msal-angular`) |
| State | NgRx 22 (store, effects, entity, router-store). Logs are persisted with `ngrx-store-localstorage` |
| Forms | Dynamic `FormNode` forms (legacy), moving to **Angular signal forms** (`@angular/forms/signals`) |
| HTTP cache | `@ngneat/cashew` (`withCache`, `HttpCacheManager`, keys in `CacheKeys`) |
| Tests | Vitest through `@angular/build:unit-test`, with jsdom |
| Lint/format | Biome for TS/JS; `bun fmt` (Prettier-compatible) for HTML/SCSS |
| Utilities | `lodash-es` (named imports), `dayjs`, `rxjs` 7 |
| Errors/analytics | Sentry, Google Tag Manager |

## Commands

`package.json` `scripts` is the single source of truth for commands. Run `npm run` to list them. Don't copy the list here. `npm start` writes the environment file through `setenv.ts`, then runs `ng serve` on http://localhost:4200.

CI (`.github/workflows/ci.yml`) is the source of truth for what must pass. It runs a Snyk security job, then lint, format check, tests with coverage and a production build. **Before you call a change done, run the same lint, format check and test scripts CI runs.**

Git hooks (husky):
- `pre-commit`: lint-staged, then `security-checks` (git-secrets, scanrepo)
- `commit-msg`: commitlint

## Repo layout

```
src/app/
  components/   # generic, presentational UI (button, tag, pagination, ...)
  core/         # app shell: header, footer, spinner, global error/warning
  features/     # lazy-loaded routed areas, each with its own *.routes.ts
  forms/        # dynamic form components, FormNode templates, validators, record sections
    custom-sections-v2/  # tech record sections (view/edit/summary)
  store/        # NgRx, one folder per domain, plus app-store.module.ts and index.ts
  services/     # HTTP and business logic, one folder per domain
  guards/ interceptors/ resolvers/ pipes/ directives/ utils/ shared/
  models/       # interfaces (*.model.ts) and enums (*.enum.ts)
src/mocks/      # shared test fixtures and service mocks
src/environments/  # setenv.ts writes environment.deploy.ts (git-ignored) or environment.prod.ts from .env
```

### Path aliases

Import through the specific aliases in `tsconfig.json`: `@components/*`, `@core/*`, `@features/*`, `@forms/*`, `@guards/*`, `@interceptors/*`, `@models/*`, `@pipes/*`, `@resolvers/*`, `@services/*`, `@shared/*`, `@store/*`, `@directives/*`, `@environments/*`, `@mocks/*`.

- Don't use long relative paths (`../../`). Relative imports are fine for siblings in the same folder, for example a spec importing `../button.component`.
- There is also a catch-all `@/*` alias, so you will see `@/src/app/services/...` in about 680 imports. **Use the specific alias in new code** (`@services/...`, not `@/src/app/services/...`).

## Formatting

Biome enforces this. The config is `@dvsa/biome-config`, with some rules relaxed in `biome.json`.

- **Tabs** for indentation (width 2), line width **120**, LF line endings
- Single quotes, semicolons, ES5 trailing commas, arrow parentheses always
- HTML and SCSS are formatted with `bun fmt`
- Unused imports are an **error**. Biome sorts imports.

Run `npm run lint:fix` instead of formatting by hand. `biome.json` turns off several recommended rules (for example `noExplicitAny` and `noNonNullAssertion`). That is legacy tolerance, not permission: still avoid `any` and `!` in new code.

## TypeScript style

### Prefer immutable operations

Don't mutate arrays or objects in place. Return new ones. Data here mostly comes from the NgRx store, and NgRx freezes state in dev builds by default, so mutating a selected array throws (or, in prod, silently corrupts shared state). Tests share one environment (`isolate: false`), so mutating an imported fixture leaks into other spec files.

| Instead of (mutates) | Use (returns a copy) |
|---|---|
| `arr.sort(fn)` | `arr.toSorted(fn)` |
| `arr.reverse()` | `arr.toReversed()` |
| `arr.splice(i, n, ...items)` | `arr.toSpliced(i, n, ...items)` |
| `arr[i] = value` | `arr.with(i, value)` |
| `arr.push(item)` on existing data | `[...arr, item]` |
| `obj.key = value` on existing data | `{ ...obj, key: value }` |
| `cloneDeep(obj)` (lodash) | `structuredClone(obj)` |

These ES2023 methods are available (`lib: ES2024` in `tsconfig.json`; see `.browserslistrc` for browser targets).

`push` or assignment is fine on a **local** array or object you just created in the same function (for example, building up a result in a loop). When you change existing code that uses `.sort()`, `.splice()` or `cloneDeep` (about 36 mutating calls and 50 `cloneDeep` calls today), switch it to the immutable version.

### Other TypeScript rules

- `tsconfig` is strict, with `noImplicitOverride`, `noPropertyAccessFromIndexSignature` and `noImplicitReturns`. Write code that passes without casts.
- Import RxJS operators and creation functions from `'rxjs'` (`import { map, of, switchMap } from 'rxjs'`), not `'rxjs/operators'`.

## Angular conventions

### Components

All components are **standalone**. `NgModule`s remain only for NgRx state registration and interceptors. Don't add new ones for components.

- Files: `<name>.component.ts`, `.html` and `.scss`, in `<name>/`
- Selector: `app-<name>`. Form controls use `govuk-<name>`.
- Class: `<Name>Component`

```ts
@Component({
	selector: 'app-button',
	templateUrl: './button.component.html',
	styleUrls: ['./button.component.scss'],
	changeDetection: ChangeDetectionStrategy.OnPush,
	imports: [NgTemplateOutlet, PreventDoubleClickDirective],
})
export class ButtonComponent {
	readonly id = input<string>();
	readonly disabled = input(false);
	readonly clicked = output();
}
```

Rules:
- **Templates and styles go in separate files.** Use `templateUrl` and `styleUrls` that point to the `.html` and `.scss` next to the `.ts`. Inline `template:` is only OK for tiny wrappers (under ~10 lines, for example the `*-wrapper.component.ts` route wrappers and `base-dialog`). When editing an existing component, keep its current pattern. Don't move markup from the `.html` file into the `.ts`.
- **`ChangeDetectionStrategy.OnPush`** on every new component. Drive the view from signals so OnPush just works.
- **DI uses `inject()`** in field initialisers. Never use constructor injection.
- **Use signal `input()` and `output()`**, declared `readonly`, not `@Input` or `@Output`. A few legacy `@Input`s remain.
- Fields used only by the template are `protected readonly` (for example `protected readonly FormNodeWidth = FormNodeWidth;`).
- **Read the store with `store.selectSignal(...)`.** Derive values with `computed()`. Use `store.select()` plus the `async` pipe only where you need an RxJS pipeline.
- Templates use the **built-in control flow** (`@if`, `@for`, `@switch`). Don't add `*ngIf` or `*ngFor`. A handful of legacy uses remain.
- **Smart/presentational split:** components in `features/` select from the store and call services. Components in `components/` are driven only by inputs and outputs, with no store and no HTTP.
- To unsubscribe from manual subscriptions, use `takeUntilDestroyed()`. Don't add new `destroy$` subjects.

### Templates and styling

- Use **GOV.UK Frontend** markup and classes (`govuk-button`, `govuk-form-group`, `govuk-summary-list`, ...). Reuse the existing `app-*` and `govuk-*` components before writing raw markup.
- SCSS imports GOV.UK base (`@import 'node_modules/govuk-frontend/govuk/base';`) and uses its helpers: `govuk-colour()`, `govuk-spacing()`, `govuk-media-query()`, `$govuk-*` variables. Don't hard-code hex colours or pixel spacing.
- Interactive elements and key labels get a **kebab-case `id`**. Reusable components take ids as inputs (`id = input<string>()`). Add ids to new interactive elements. Don't rename or remove existing ones, because the `cvs-vtm-automation` Playwright suite selects elements by `#id` (and by `data-testid`).
- Accessibility is required: labels for every control, error summaries that link to fields, and correct heading order. Follow the GOV.UK pattern for the component.

### Providers over modules

Configure the app with standalone provider functions, not NgModules: `provideRouter`, `provideHttpClient(withInterceptors(...))`, `provideStore`/`provideState`, `provideEffects`, and so on. Don't add new `importProvidersFrom(SomeModule)` or `Module.forRoot()` calls. When a library offers a `provide*()` function, use it.

`src/main.ts` still wraps several modules in `importProvidersFrom` (`AppRoutingModule`, `AppStoreModule`, `InterceptorModule`, `MsalModule`, `GoogleTagManagerModule`). Move them to provider functions as part of planned work, not as a side effect of an unrelated change.

### Routing

- Each feature has a `<feature>.routes.ts` that exports `routes: Routes`, lazy loaded with `loadChildren`/`loadComponent`.
- Route path segments come from enums in `@models/routes.enum` (`RootRoutes`, `TechRecordRoutes`, ...). Don't hard-code paths.
- Access is controlled with guards in `guards/` (role, feature toggle, cancel-edit), and data loading with resolvers in `resolvers/`.

### Services (`src/app/services`)

- **New services use `@Service()`** (Angular 22), one folder per domain. `@Service()` is provided in root automatically, and the compiler rejects constructor injection, so it enforces `inject()`. See [Creating and using services](https://angular.dev/guide/di/creating-and-using-services).
- For a service that should not be global (scoped to a component or route), use `@Service({ autoProvided: false })` and add it to that `providers` list.
- Existing services use `@Injectable({ providedIn: 'root' })`. Switch one to `@Service()` when you're already changing it.
- All HTTP calls go through `HttpService` (`@services/http/http.service`). Components never call the API directly. For reads that can be cached, use `withCache` with a `CacheKeys` entry.

### Forms

- **New and migrated test-record sections use Angular signal forms** (`FormField` from `@angular/forms/signals`). The form tree lives on the service (for example `TestService.form`), and components read and set values through it. See `features/test-records/custom-sections/`.
- Tech record sections use `forms/custom-sections-v2` and the `govuk-form-group-*` controls in `forms/components`.
- The `FormNode` dynamic forms (`forms/templates`, `services/dynamic-forms`) are legacy. Don't extend them for new work unless the area hasn't been migrated yet.

### Models and enums

- Models are **interfaces** in `src/app/models/<area>/<name>.model.ts`. Prefer backend types from `@dvsa/cvs-type-definitions` when one exists.
- Enums use a `PascalCase` name and, in new enums, `SCREAMING_SNAKE_CASE` members (`export enum VehicleType { PSV = 'psv' }`), in `*.enum.ts` files under `models/`. Some older enums have `PascalCase` members; don't rename them just to match. Don't use `const enum`.
- New file names are kebab-case (`test-type.enum.ts`). Older camelCase and `-enum.ts` files exist; leave them as they are unless you're already moving them.

## NgRx store

One folder per domain under `src/app/store/<domain>/`, with a barrel `index.ts` (import from `@store/<domain>`).

| File | Contents |
|---|---|
| `<domain>.actions.ts` | actions |
| `<domain>.reducer.ts` | `STORE_FEATURE_<DOMAIN>_KEY`, state interface, initial state, reducer, feature selector |
| `<domain>.selectors.ts` | `createSelector` selectors. New slices also export an aggregate `export const <Domain>Selectors = { ... }` |
| `<domain>.effects.ts` | `@Injectable()` class, `inject()` fields, `name$ = createEffect(() => ...)` |
| `<domain>-state.module.ts` | legacy slices only: `StoreModule.forFeature` and `EffectsModule.forFeature` |

Patterns:
- **New action files use `createActionGroup`** (as `feature-flags` and `batch` do), exported as `<Domain>Actions`. Most existing slices use `createAction` with a `[Source] Event` prefix. Keep that style when you edit one of those files.
- **New reducers use `createFeature`**, exported as `<domain>Feature`, which generates selectors.
- Consumers of new slices import the `<Domain>Selectors` object (`<Domain>Selectors.selectFoo`). Use `createEntityAdapter` for collections keyed by id.
- Effects catch errors inside the inner observable (`catchError((e) => of(xFailed({ error: e.message })))`) so the effect stream stays alive. Non-dispatching effects use `{ dispatch: false }`.
- Use `concatLatestFrom` from `@ngrx/operators` to read state inside an effect.

**When you add a new slice, register it:**
1. `src/app/store/index.ts`: the `State` interface and `initialAppState`
2. `src/main.ts`: `provideState(<domain>Feature)` and `provideEffects(<Domain>Effects)` in the `providers` list. Don't create a new `<domain>-state.module.ts`.

## Cross-cutting concerns

- **Feature flags:** `FeatureToggleService.isFeatureEnabled('flag-key')`. Use the feature toggle guard for routes. When a flag is retired, remove the flag checks and the dead branch.
- **Errors:** user-facing errors go through `GlobalErrorService`, which shows them in the GOV.UK error summary.
- **Environment config:** read values from `environment` (`@environments/environment`). `setenv.ts` writes `.env` values into `environment.deploy.ts` (or `environment.prod.ts` with `--environment=prod`), and `angular.json` file replacements swap it in. To add a variable, update `setenv.ts`, `.env.example`, `environment.ts` and `environment.prod.ts`.

## Testing

- **Vitest globals**: `describe`, `it`, `expect` and `vi`. Use `vi.fn()` and `vi.spyOn()`. **Never use Jest APIs.**
- Specs go in a `__tests__/` folder next to the code: `button/__tests__/button.component.spec.ts`.
- Describe blocks are named after the class: `describe('ButtonComponent')`.
- Component specs use `TestBed.configureTestingModule({ imports: [XComponent], providers: [...] })`.
- **Store:** `provideMockStore({ initialState: initialAppState })`. Use `store.overrideSelector(...)` for selector values. `test-providers.ts` refreshes each `MockStore` and resets selector overrides after each test.
- **Shared environment:** Vitest runs with `isolate: false`. **Never mutate imported fixtures or initial state.** Copy them with `structuredClone` in `beforeEach`.
- **Effects:** `provideMockActions(() => actions$)`, using a `ReplaySubject` or `TestScheduler` marbles.
- **Mocks:** reuse `src/mocks/` (`@mocks/*`) before you write new ones. New mock files are named `<kebab-name>.mock.ts`, and service mocks export `class XServiceMock`.
- End-to-end tests live in `cvs-vtm-automation` (Playwright).

## Commits, branches and PRs

- Use **Conventional Commits** (enforced by commitlint). The scope is the Jira ticket: `feat(CB2-12345): short description`. Use `CB2-0000` when there is no ticket. The subject should be lower case.
- Allowed types: `feat`, `fix`, `chore`, `test`, `perf`, `refactor`, `docs`, `ci`, `revert`, `breaking`, `breaking_change`. These rules are shared with `cvs-app-mobile`.
- Branches: `feature/CB2-12345` (or `feat/`), `fix/CB2-12345`, `chore/<desc>`. Release branches are `release/**`.
- PRs target `develop`. Follow `.github/pull_request_template.md`. Pushes to `develop` deploy automatically.

## Shared CVS frontend conventions

This section is identical in `cvs-app-mobile` and `cvs-app-vtm`. Keep the two copies in sync: change both in the same pair of PRs.

### Already common to both apps

- Angular 22 standalone components, `inject()`, signal `input()`/`output()`, `selectSignal`, built-in control flow
- Separate `.html`/`.scss` files. Inline templates only for templates under ~10 lines.
- Immutable array and object operations (`toSorted`, `toSpliced`, spread, `structuredClone`)
- NgRx with `concatLatestFrom`, errors caught in inner observables
- Vitest only. Specs in `__tests__/`. `provideMockStore` with selector reset under `isolate: false`.
- Biome via `@dvsa/biome-config` (tabs, width 120, single quotes); `bun fmt` for HTML/SCSS
- `lodash-es` named imports, `dayjs` for dates, types from `@dvsa/cvs-type-definitions`
- `isFeatureEnabled('flag-key')` for feature flags; remove dead branches when a flag is retired
- Kebab-case element ids for automation
- Conventional Commits with a `CB2-` ticket scope, the same PR template, PRs to `develop`

### Agreed standards for new code

The two apps differed on these, so the team picked one way. Apply them to **new code**, and to existing code you are already changing. Don't open PRs that only reformat old code to match.

| Area | Standard |
|---|---|
| Services | `@Service()` (root-provided, `inject()` only). `@Service({ autoProvided: false })` for scoped services. |
| App configuration | `provide*()` provider functions. No new NgModules, `importProvidersFrom` or `forRoot()`. |
| Change detection | `ChangeDetectionStrategy.OnPush` on every new component, driven by signals |
| NgRx actions | `createActionGroup({ source, events })`, exported as `XActions` |
| NgRx reducers | `createFeature({ name, reducer })`, exported as `xFeature` |
| NgRx registration | Standalone providers (`provideState`/`provideEffects` or the root `provideStore` map). No new state `NgModule`s. |
| Selectors | One aggregate object per slice, `export const XSelectors = { ... }`. Consumers use `XSelectors.selectFoo`. |
| Enums | `PascalCase` enum name, `SCREAMING_SNAKE_CASE` members: `export enum VehicleType { PSV = 'psv' }`. Never `const enum`. |
| Spec `describe` | The class or unit name only: `describe('VehicleDetailsPage')`, `describe('FeatureFlagReducer')` |
| RxJS imports | Everything from `'rxjs'`, never `'rxjs/operators'` |
| Deep clone | `structuredClone`, never lodash `cloneDeep` |
| Unsubscribing | `takeUntilDestroyed()` (or `DestroyRef`). No new `destroy$` subjects. |
| Mocks | Files named `<kebab-name>.mock.ts`, service mocks as `class XServiceMock`, kept under the app's mock root (`@test-config/*` in mobile, `@mocks/*` in VTM) |
| npm scripts | `npm test` (single run with coverage), `npm run test:watch`, `npm run test:ci` (what CI runs) |
| commitlint | The same rules file in both repos: conventional types plus `ci`, `docs`, `revert`, `breaking`; lower-case subject |
| Git hooks | `pre-commit`: lint-staged and a secrets scan (git-secrets, scanrepo). `commit-msg`: commitlint. No `pre-push`. Snyk runs in CI. |

## Things to avoid

- `any`, `@ts-ignore` and non-null `!`, even where Biome allows them. Narrow the type instead.
- Mutating array methods (`.sort()`, `.reverse()`, `.splice()`) on data you didn't create, and `cloneDeep`. See [Prefer immutable operations](#prefer-immutable-operations).
- New `NgModule`s, `importProvidersFrom` or `forRoot()` calls (use `provide*()` functions), constructor injection, `@Input`/`@Output`, `*ngIf`/`*ngFor`
- Extending the legacy `FormNode` templates for areas that already use signal forms
- Calling `HttpClient` from components; use `HttpService`
- Hard-coded colours or spacing in SCSS; use GOV.UK helpers
- Default lodash imports (`import _ from 'lodash-es'`). Use named imports.
- Committing `src/environments/environment.deploy.ts`, which `setenv.ts` generates
- Committing `.env` files or secrets. The pre-commit hook runs git-secrets, but don't rely on it.
