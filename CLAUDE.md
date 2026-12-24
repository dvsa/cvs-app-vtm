# CLAUDE.md

@AGENTS.md

## Claude Code notes

- Use [docs/llms.txt](docs/llms.txt) to find relevant pages. For the whole site, see [docs/llms-full.txt](docs/llms-full.txt).
- Before you finish a change, run the lint, format check and test scripts that `.github/workflows/ci.yml` runs (names are in `package.json`). While iterating, run a single spec with `npx ng test --watch=false --include='src/path/to/__tests__/foo.spec.ts'`.
- Before you finish a change, check the [Documentation](AGENTS.md#documentation) table and update the pages it points to. If you touched `docs/`, run `npm run build` in `docs/`.
- For performance work, use the project skill in `.claude/skills/angular-performance`.
- The pre-commit hook runs `security-checks`, which needs `git-secrets` and `scanrepo` installed locally. If a commit fails there, tell the user. Don't bypass it with `--no-verify`.
- `.env` files are not in the repo. Don't create or guess them. Copy `.env.example` only if the user asks.
