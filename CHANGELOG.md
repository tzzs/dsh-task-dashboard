# Changelog

All notable changes to this project are documented here. Release Please updates this file.

## [1.1.2](https://github.com/tzzs/dsh-task-dashboard/compare/v1.1.1...v1.1.2) (2026-12-19)


### Bug Fixes

* discover dashboard tests on Node 20 ([#44](https://github.com/tzzs/dsh-task-dashboard/issues/44)) ([cbf4c12](https://github.com/tzzs/dsh-task-dashboard/commit/cbf4c12bb136757420026186e84802833a304447))

## [1.1.1](https://github.com/tzzs/dsh-task-dashboard/compare/v1.1.0...v1.1.1) (2026-12-16)


### Bug Fixes

* **ci:** configure the npm registry for trusted publishing ([#36](https://github.com/tzzs/dsh-task-dashboard/issues/36)) ([8cd60b4](https://github.com/tzzs/dsh-task-dashboard/commit/8cd60b44ebc603bb280d49af9d3a731c88fb9e73))
* **ci:** empty NODE_AUTH_TOKEN so npm uses trusted publishing ([#37](https://github.com/tzzs/dsh-task-dashboard/issues/37)) ([bd0c5d1](https://github.com/tzzs/dsh-task-dashboard/commit/bd0c5d1233a8dfd0399f1b96ca5ed9a40f0cc875))
* **ci:** upgrade npm before trusted publishing ([#34](https://github.com/tzzs/dsh-task-dashboard/issues/34)) ([4d3a6d1](https://github.com/tzzs/dsh-task-dashboard/commit/4d3a6d1f282337102ef75a226f632691e73cb0ee))
* **client:** let the focus-within container draw the only focus ring ([#41](https://github.com/tzzs/dsh-task-dashboard/issues/41)) ([9d2068a](https://github.com/tzzs/dsh-task-dashboard/commit/9d2068afab7be37bc43671fefee379a997fa8256))
* **client:** stack the watch tables at narrow widths ([#42](https://github.com/tzzs/dsh-task-dashboard/issues/42)) ([ea7761a](https://github.com/tzzs/dsh-task-dashboard/commit/ea7761a13db1876f217a1c2b9fca91d766abc304))

## [1.1.0](https://github.com/tzzs/dsh-task-dashboard/compare/v1.0.0...v1.1.0) (2026-12-15)


### Features

* **client:** polish project picker selection states and keyboard close ([#30](https://github.com/tzzs/dsh-task-dashboard/issues/30)) ([7a6434e](https://github.com/tzzs/dsh-task-dashboard/commit/7a6434e899382d05f2a8f2e13fdbceeb8b27e67c))
* **settings:** replace the fixed panel with a modal dialog ([#29](https://github.com/tzzs/dsh-task-dashboard/issues/29)) ([1c1a71d](https://github.com/tzzs/dsh-task-dashboard/commit/1c1a71d44025bc7241907de2ee86a057609dbadb))


### Bug Fixes

* **host:** admit requests under DSH 0.3.0 and make the narrow layout readable ([#33](https://github.com/tzzs/dsh-task-dashboard/issues/33)) ([835a616](https://github.com/tzzs/dsh-task-dashboard/commit/835a6163e2d8f5b8aff520bddb9dab89a2c92c1b))

## [1.0.0](https://github.com/tzzs/dsh-task-board/compare/v0.4.0...v1.0.0) (2026-12-03)


### ⚠ BREAKING CHANGES

* the Host row id and every HTTP route changed, so an installed profile must swap the `task-board` entry for `task-dashboard`. The data directory is migrated automatically on first start.

### Code Refactoring

* rename Task Board to Task Dashboard ([#25](https://github.com/tzzs/dsh-task-board/issues/25)) ([d519f48](https://github.com/tzzs/dsh-task-board/commit/d519f484497d975548016f519311183b32190567))

## [0.4.0](https://github.com/tzzs/dsh-task-dashboard/compare/v0.3.0...v0.4.0) (2026-12-03)


### Features

* **board:** dock settings, group tasks, and title sessions from messages ([#20](https://github.com/tzzs/dsh-task-dashboard/issues/20)) ([a44a16b](https://github.com/tzzs/dsh-task-dashboard/commit/a44a16b146b92c82dba1016ba2adfca8ea413529))


### Bug Fixes

* **ci:** publish to npm with trusted publishing instead of a token ([#24](https://github.com/tzzs/dsh-task-dashboard/issues/24)) ([0f25ae6](https://github.com/tzzs/dsh-task-dashboard/commit/0f25ae6fd80bbcecf88d4912ae6cb71c614389a2))
* **client:** clamp the project picker popover to the viewport ([#23](https://github.com/tzzs/dsh-task-dashboard/issues/23)) ([d0d9526](https://github.com/tzzs/dsh-task-dashboard/commit/d0d9526086d1ca17613d4069fa75763e9dba778c))
* **client:** harmonise the project picker with the app bar ([#22](https://github.com/tzzs/dsh-task-dashboard/issues/22)) ([d848033](https://github.com/tzzs/dsh-task-dashboard/commit/d848033890d85640779a0d4dfebbe1f5063f6f94))

## [0.3.0](https://github.com/tzzs/dsh-task-dashboard/compare/v0.2.3...v0.3.0) (2026-11-30)


### Features

* add Task Watch with Issues, PRs, Projects, and audited auto-claim ([#13](https://github.com/tzzs/dsh-task-dashboard/issues/13)) ([10530eb](https://github.com/tzzs/dsh-task-dashboard/commit/10530eb7ab8f951fd668206c130a4ef88191cad9))
* **watch:** prepare a clone and deterministic worktree before a claim ([#19](https://github.com/tzzs/dsh-task-dashboard/issues/19)) ([8717cc1](https://github.com/tzzs/dsh-task-dashboard/commit/8717cc1d1de594fa669f83484b18d1d991f968ef))


### Bug Fixes

* **docs:** replace the duplicated Projects screenshot with real states ([#16](https://github.com/tzzs/dsh-task-dashboard/issues/16)) ([35ee984](https://github.com/tzzs/dsh-task-dashboard/commit/35ee98436824139d4a1985db1fff8a06f02f9b56))
* **watch:** classify invalid watches correctly and add a cleanup entry ([#18](https://github.com/tzzs/dsh-task-dashboard/issues/18)) ([0454a1f](https://github.com/tzzs/dsh-task-dashboard/commit/0454a1f35f1c6f34aad91330ae96d7d34464fa63))
* **watch:** name each failed project, classify the reason, and retry one at a time ([#17](https://github.com/tzzs/dsh-task-dashboard/issues/17)) ([8822b52](https://github.com/tzzs/dsh-task-dashboard/commit/8822b528d81e6ce9004e9b4f1d824aa666edcc05))

## [0.2.3](https://github.com/tzzs/dsh-task-dashboard/compare/v0.2.2...v0.2.3) (2026-11-28)


### Bug Fixes

* **pkg:** guard the [@tanzz](https://github.com/tanzz) package scope with a test ([#9](https://github.com/tzzs/dsh-task-dashboard/issues/9)) ([0a02c2e](https://github.com/tzzs/dsh-task-dashboard/commit/0a02c2e80dac134a19d9876ae9eb9f447c7690b2))

## [0.2.2](https://github.com/tzzs/dsh-task-dashboard/compare/v0.2.1...v0.2.2) (2026-11-28)


### Bug Fixes

* **client:** keep task board cards content-sized with token spacing ([#6](https://github.com/tzzs/dsh-task-dashboard/issues/6)) ([c9522e0](https://github.com/tzzs/dsh-task-dashboard/commit/c9522e0a23b30953d6ce00b87ba7b56bc1b44342))

## [0.2.1](https://github.com/tzzs/dsh-task-dashboard/compare/v0.2.0...v0.2.1) (2026-11-28)


### Bug Fixes

* **ci:** publish from the release workflow ([#4](https://github.com/tzzs/dsh-task-dashboard/issues/4)) ([9724273](https://github.com/tzzs/dsh-task-dashboard/commit/97242736912dd072cf24f9b12f770315eba345b4))

## [0.2.0](https://github.com/tzzs/dsh-task-dashboard/compare/v0.1.0...v0.2.0) (2026-11-28)


### Features

* add multi-session Task Dashboard with LM summaries ([#1](https://github.com/tzzs/dsh-task-dashboard/issues/1)) ([c9cc0c6](https://github.com/tzzs/dsh-task-dashboard/commit/c9cc0c6763df6be65d0ee5477dc58449a24da35b))

## 0.1.0

- Initial Task Dashboard implementation with five board states, bounded LM semantic summaries, SSE updates, and Chinese and English UI.
