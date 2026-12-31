# Developing @solidora/web-page

How to work on this repository: setup, commands, and what a change here has to keep true.
The rules shared by every solidora repository (reporting issues, branch and commit
conventions, pull requests, releases) are in the organization's
[CONTRIBUTING.md](https://github.com/solidora/.github/blob/main/CONTRIBUTING.md), and
vulnerabilities are reported as its
[SECURITY.md](https://github.com/solidora/.github/blob/main/SECURITY.md) describes.

## Setup

Requires [Vite+](https://viteplus.dev/) (`vp`) and [Deno](https://deno.com/) in the PATH. Vite+
downloads the pinned package manager ([Bun](https://bun.com/)) and a compatible
[Node.js](https://nodejs.org/) on its own.

```bash
git clone https://github.com/solidora/web-page-ts.git
cd web-page-ts
vp install
```

## Development Commands

| Command                  | What it does                                                                      |
| ------------------------ | --------------------------------------------------------------------------------- |
| `vp test`                | Run all tests                                                                     |
| `vp run build`           | Build every package                                                               |
| `vp check`               | Format, lint, and type-check                                                      |
| `vp run verify-packages` | Pack every publishable package and check the tarball (needs a build first)        |
| `vp run fallow`          | Analyze code quality from the coverage report                                     |
| `vp run bench`           | Run the benchmarks in `packages/*/bench` (CodSpeed measures them in CI)           |
| `vp run ready`           | The full local gate: build, check, verify, e2e, TypeScript floor, tests, mutation |

## Local gate

Before pushing, run `vp run ready`. Commit scopes are the package folder names, e.g.
`feat(core): ...`.

## Benchmarks

`packages/core/bench/*.bench.ts` measures the manual provider with Vitest's `bench` fixture; with a
real page, the browser's own work would dominate. The `CodSpeed` workflow runs `vp run bench`
under [CodSpeed](https://codspeed.io)'s CPU simulation on every push to `main` and every pull
request, and reports on the pull request which benchmarks got faster or slower. To measure locally
the same way, install the [CodSpeed CLI](https://codspeed.io/docs/cli) and run
`codspeed run -m simulation -- vp run bench`.

`packages/core/bench/swap.html` compares `swap()` with a plain replacement, in a real browser. Run
`vp dev` in `packages/core`, open `/bench/swap.html` and click "Run".

## Two modes, one behavior

A test on the manual provider is only worth what the native one does the same way. Both are the same
code, `packages/core/src/page.ts`, on a document that has the few parts of the DOM listed in
`dom.ts`: the browser's `document`, or a small one in memory (`memory-document.ts` and
`memory-element.ts`). `packages/core/test/contract.test.ts` runs every test on both, with
[jsdom](https://github.com/jsdom/jsdom) in the place of a browser.

A browser draws the new version of `prepareSwap()` in advance: `native-layer.ts` puts it, transparent,
over the old one, and `native-stage.ts` shows it. `native-swap.test.ts` simulates the layout that
jsdom doesn't have: after a change there, also compare with real input in Chrome 137 and Firefox 141.

Only the actor is simulated: `memory-actor.ts` sends the events that a browser does, in the same
order. It was compared with real clicks and keys in Chrome 137 and Firefox 141: before changing what
`manual.test.ts` expects, check it there too.

Neither entry point may use the DOM's types: the published ones must work without them.

## The compat addon

`packages/addon-compat` calls core in both modes: `document.ts` is the same `document` for both, on the one
that core works on. What it gives depends on the mode: the browser's own elements and events in native
mode, and in tests ours, with the DOM's names on core's page in memory (`element.ts`).
`test/scenarios.ts` does the same things with the DOM itself, with the addon on a native page, and with the
addon in memory. `contract.test.ts` compares what the three give, with jsdom in the place of a browser. They
also gave the same in Chrome 137 and Firefox 141. A member that the addon doesn't have must throw
(`gap.ts`), never give `undefined`: when you add one, add it to a scenario and to the README too.
