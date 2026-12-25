# Contributing

1. Follow the [team plan](docs/TEAM_PLAN.md): one version, one branch `<you>/<version>-<topic>`, one pull request. Start from your last branch if it is not merged yet.
2. Put code where the [architecture](docs/ARCHITECTURE.md) says it belongs. Keep one page or component per file and keep `franchise` free of React.
3. Run `npm run typecheck`, `npm run test:js` and `npm run smoke`. Pull requests run the same checks.
4. Open a pull request with what changed, how you tested it and what you could not test.

Never commit saves, game assets, player photos, credentials or machine paths.
