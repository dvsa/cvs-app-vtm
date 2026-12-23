---
okf:
  type: decision
description: Why Biome replaced ESLint and Prettier for TypeScript, and which rules were relaxed.
---

# ADR 0002: Biome replaces ESLint

- Status: Accepted
- Date: 2024-08-14 (merged)

## Context

VTM checked TypeScript with ESLint and formatted it with Prettier. That took the shared `@dvsa/eslint-config-ts` package plus separate plugins for Angular, TypeScript, imports, NgRx and Prettier.

Adopting the shared ESLint rules had already needed extra setup in VTM. A [2023 spike](https://dvsa.atlassian.net/wiki/spaces/HVT/pages/362676364) describes the parser, import resolver, ignore patterns and rule exclusions involved.

There were two reasons to change:

- **Standard tooling.** Biome is DVSA's chosen tool for linting and formatting, so VTM moved to match.
- **Speed.** ESLint took upwards of 30 seconds to run, which was a bottleneck both locally and in CI.

## Decision

Use Biome to lint and format TypeScript, with rules from the shared `@dvsa/biome-config` package.

- `npm run lint` runs `biome check src`, and `npm run lint:fix` applies fixes.
- The ESLint packages and plugins were removed.
- Rules that the existing code broke in many places were turned off in `biome.json`, rather than fixed in the same change.

## Consequences

- Linting is no longer a bottleneck. On 23 December 2026 Biome checked all 909 files in under a second on a developer's machine.
- One tool and one config package cover linting and formatting for TypeScript, and the mobile app uses the same package.
- The change reformatted more than 700 files. When `git blame` stops at this commit, look at the one before it.
- The relaxed rules include `noExplicitAny` and `noNonNullAssertion`. They are off for legacy code, not as advice. `AGENTS.md` still asks new code to avoid both.
- Biome does not replace the Angular template or NgRx lint plugins, so nothing checks those rules automatically now.
- Biome does not format the HTML and SCSS. `bun fmt` does that today.

## Sources

- Pull request [#1544](https://github.com/dvsa/cvs-app-vtm/pull/1544). The reasons for the change came from the VTM development team.
- Checked against the code on 23 December 2026.
