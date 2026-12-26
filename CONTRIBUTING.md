# Contributing

1. Follow the [team plan](docs/TEAM_PLAN.md): one focused session, one branch `<you>/<session>-<topic>` from the newest `main`, one pull request.
2. Put code where the [architecture](docs/ARCHITECTURE.md) says it belongs. Keep one page or component per file and keep `franchise` free of React.
3. Add a file to [changes](changes/README.md) and run `node scripts/release-check.mjs`. It runs the types, tests and smoke test, opens older careers and tries other open pull requests.
4. Open a pull request with what changed, how you tested it and what you could not test.

Never commit credentials or machine paths.
