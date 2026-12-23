---
okf:
  type: guide
description: Get VTM running on your machine, and fix the common start-up problems.
---

# Local setup

## You need

- Node and npm at the versions in `.nvmrc` and `package.json`
- [git-secrets](https://github.com/awslabs/git-secrets) and `scanrepo`, for the pre-commit hook
- a DVSA account with VTM roles in a non-production environment
- values for the `.env` file, from another developer

## Run it

1. Run `npm install`.
2. Copy `.env.example` to `.env` and fill it in. See [Configuration](/technical/configuration).
3. Run `npm start` and open `http://localhost:4200`.

`npm start` writes the environment file with `setenv.ts` and then runs `ng serve`. To use another set of values, create `.env.dev1` or `.env.dev2` and run `npm run start:dev1` or `npm run start:dev2`.

## Run these docs

From `docs/`, run `npm install`, then `npm start`. The pre-commit hook needs these dependencies whenever you commit a change under `docs/`.

## Debug

The "Launch Chrome" configuration in VS Code runs the app and attaches the debugger. Set `EnableDevTools=true` in `.env` to inspect the store with Redux DevTools.

## Common problems

| Problem | Try |
| --- | --- |
| Sign-in loops or fails | Check the client ID, authority and redirect address in `.env` |
| Home page is empty | Your account has no VTM roles in that environment |
| An `.env` change has no effect | Restart `npm start`, because values are written at start-up |
| Odd build errors after switching branch | Run `npm run start-no-cache` |
