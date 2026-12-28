# @openokr/cli

## 0.12.0

### Minor Changes

- [#269](https://github.com/open-okr/open-okr/pull/269) [`b5348ee`](https://github.com/open-okr/open-okr/commit/b5348ee9592edfbe8d853425c80fcc26a2b4da8f) Thanks [@agungksidik](https://github.com/agungksidik)! - `okr login --url <instance> --mcp` now gets an agent token for `okr mcp` from the same browser approval as the script token, so nobody copies one by hand. The approval page names each kind of token being asked for, and the audit row names them too. A plain `okr login`, and every older `okr`, still receives a script token alone (migration 0179).

## 0.11.0

No changes in this release.

## 0.10.1

No changes in this release.

## 0.10.0

No changes in this release.

## 0.9.1

No changes in this release.

## 0.9.0

### Patch Changes

- [#215](https://github.com/open-okr/open-okr/pull/215) [`7f36cc6`](https://github.com/open-okr/open-okr/commit/7f36cc67b39d0cc40badb2c681f2f7e8ba494b3c) Thanks [@agungksidik](https://github.com/agungksidik)! - `okr mcp` refuses a profile address that is not https (except localhost) and refuses to follow a redirect, so the agent token is only sent to the address in the profile.

## 0.8.1

No changes in this release.

## 0.8.0

No changes in this release.

## 0.7.0

No changes in this release.

## 0.6.0

No changes in this release.

## 0.5.0

No changes in this release.

## 0.4.0

No changes in this release.

## 0.3.1

No changes in this release.

## 0.3.0

No changes in this release.

## 0.2.0

### Patch Changes

- [#110](https://github.com/open-okr/open-okr/pull/110) [`da29c34`](https://github.com/open-okr/open-okr/commit/da29c3482e18935aff91ff16f82c9a44fd4c5089) Thanks [@akmalakhpah](https://github.com/akmalakhpah)! - `okr` prints a long answer whole when its output goes to a pipe. It used to stop at 64 KB, so `okr goals list` on a workspace with a few hundred objectives printed half a JSON document.

## 0.1.2

No changes in this release.

## 0.1.1

No changes in this release.

## 0.1.0

No changes in this release.
