# Third-Party Notices

VH Team Fighters is proprietary software (see [LICENSE](./LICENSE)). It is built on the
open-source components listed below, which remain under their own licences. Nothing in the
project's proprietary licence restricts the rights those licences grant for those components.

The licence of each package was read from the `license` field of its installed
`package.json` in `node_modules` (pnpm workspace, December 2026), not inferred. Versions are the
ones resolved by `pnpm-lock.yaml` at that time. The full licence text of every package ships
inside the package itself (`node_modules/<package>/LICENSE`).

## Components that need attention

| Component | Version | Licence | Note |
| --- | --- | --- | --- |
| `react-leaflet` | 5.0.0 | Hippocratic-2.1 | Not an OSI open-source licence. It adds ethical-use conditions (human rights and labour standards) on top of permissive terms. Review it before any change of use or distribution. |
| `web-push` | 3.6.7 | MPL-2.0 | File-level copyleft: modified MPL files must be published under the MPL. Used unmodified. |
| `sharp` (prebuilt `@img/sharp-*` binaries) | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later | The prebuilt binaries bundle libvips (LGPL-3.0-or-later), dynamically linked. Used unmodified. |
| `nodemailer` | 10.0.9 | MIT-0 | MIT without the attribution requirement. |

## Map data and tiles

| Source | Licence | Where |
| --- | --- | --- |
| OpenStreetMap data | Open Database License (ODbL) 1.0 | Map tiles in `ClubMap` (`/`, `/contactos`, `/associacao`) |
| OpenStreetMap standard tiles (`tile.openstreetmap.org`) | CC BY-SA 2.0, under the [OSMF tile usage policy](https://operations.osmfoundation.org/policies/tiles/) | Same; credited on the map as "© OpenStreetMap contributors" |
| OpenStreetMap Nominatim | ODbL 1.0 data, under the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/) | Admin-only geocoding (`POST /api/admin/geocode`) |

## Fonts

| Font | Licence | Files |
| --- | --- | --- |
| Bebas Neue | SIL Open Font License 1.1 | `apps/web/src/fonts/bebas-neue-*.woff2`, licence in `apps/web/src/fonts/OFL-BebasNeue.txt` |
| DM Sans | SIL Open Font License 1.1 | `apps/web/src/fonts/dm-sans-*.woff2`, licence in `apps/web/src/fonts/OFL-DMSans.txt` |

## Runtime dependencies

### Web (`apps/web`)

| Package | Version | Licence |
| --- | --- | --- |
| `next` | 15.5.29 | MIT |
| `react` | 19.1.0 | MIT |
| `react-dom` | 19.1.0 | MIT |
| `leaflet` | 1.9.4 | BSD-2-Clause |
| `react-leaflet` | 5.0.0 | Hippocratic-2.1 |
| `lucide-react` | 1.25.0 | ISC |
| `better-auth` | 1.7.29 | MIT |
| `@better-auth/passkey` | 1.7.29 | MIT |
| `@sentry/nextjs` | 11.6.0 | MIT |
| `class-variance-authority` | 0.7.1 | Apache-2.0 |
| `clsx` | 2.1.1 | MIT |
| `tailwind-merge` | 3.6.0 | MIT |
| `date-fns` | 4.4.0 | MIT |
| `react-day-picker` | 10.0.2 | MIT |
| `react-dropzone` | 20.2.1 | MIT |
| `react-easy-crop` | 6.2.5 | MIT |
| `sweetalert2` | 11.26.26 | MIT |

### API (`apps/api`)

| Package | Version | Licence |
| --- | --- | --- |
| `@nestjs/common` | 11.1.28 | MIT |
| `@nestjs/core` | 11.1.28 | MIT |
| `@nestjs/platform-express` | 11.1.28 | MIT |
| `@nestjs/config` | 4.0.4 | MIT |
| `@nestjs/typeorm` | 11.0.3 | MIT |
| `@nestjs/bullmq` | 11.0.4 | MIT |
| `typeorm` | 0.3.31 | MIT |
| `pg` | 8.23.1 | MIT |
| `ioredis` | 5.11.1 | MIT |
| `bullmq` | 5.80.10 | MIT |
| `better-auth` | 1.7.29 | MIT |
| `@better-auth/passkey` | 1.7.29 | MIT |
| `express` | 5.2.1 | MIT |
| `helmet` | 8.3.0 | MIT |
| `multer` | 2.5.0 | MIT |
| `class-validator` | 0.14.4 | MIT |
| `class-transformer` | 0.5.1 | MIT |
| `reflect-metadata` | 0.2.2 | Apache-2.0 |
| `rxjs` | 7.8.2 | Apache-2.0 |
| `@aws-sdk/client-s3` | 3.1092.0 | Apache-2.0 |
| `@aws-sdk/s3-request-presigner` | 3.1092.0 | Apache-2.0 |
| `sharp` | 0.35.5 | Apache-2.0 (binaries: Apache-2.0 AND LGPL-3.0-or-later) |
| `pdfkit` | 0.21.0 | MIT |
| `exceljs` | 4.4.0 | MIT |
| `nodemailer` | 10.0.9 | MIT-0 |
| `web-push` | 3.6.7 | MPL-2.0 |
| `deepl-node` | 2.0.0 | MIT |
| `@sentry/nestjs` | 11.6.0 | MIT |
| `dotenv` | 17.4.2 | BSD-2-Clause |

### Database (`packages/database`)

| Package | Version | Licence |
| --- | --- | --- |
| `typeorm` | 0.3.31 | MIT |
| `pg` | 8.23.1 | MIT |
| `better-auth` | 1.7.29 | MIT |
| `@paralleldrive/cuid2` | 2.3.1 | MIT |
| `reflect-metadata` | 0.2.2 | Apache-2.0 |
| `dotenv` | 17.4.2 | BSD-2-Clause |

## Development and build tooling

Used to build and test the project; not shipped to users.

| Package | Version | Licence |
| --- | --- | --- |
| `typescript` | 5.9.3 | Apache-2.0 |
| `turbo` | 2.10.6 | MIT |
| `tailwindcss` | 4.3.3 | MIT |
| `@tailwindcss/postcss` | 4.3.3 | MIT |
| `vitest` | 4.1.11 | MIT |
| `@vitest/coverage-v8` | 4.1.11 | MIT |
| `@testing-library/react` | 16.3.3 | MIT |
| `@testing-library/dom` | 10.4.2 | MIT |
| `@testing-library/user-event` | 14.6.14 | MIT |
| `jsdom` | 31.0.1 | MIT |
| `supertest` | 7.3.1 | MIT |
| `eslint` | 9.39.5 | MIT |
| `eslint-config-next` | 15.5.29 | MIT |
| `typescript-eslint` | 8.71.1 | MIT |
| `@nestjs/cli` | 11.0.24 | MIT |
| `@nestjs/schematics` | 11.1.0 | MIT |
| `@nestjs/testing` | 11.2.7 | MIT |
| `tsx` | 4.23.1 | MIT |
| `@types/*` (DefinitelyTyped) | various | MIT |

## Infrastructure images

The Docker Compose stack (`docker-compose.yml`) runs upstream images, unmodified and as separate
services, under their own licences:

| Image | Licence |
| --- | --- |
| `postgres:16-alpine` | PostgreSQL License |
| `redis:7-alpine` | BSD-3-Clause up to Redis 7.2; RSALv2 / SSPLv1 from Redis 7.4 (the floating `7` tag resolves to 7.4) |
| `dxflrs/garage:v2.3.0` | AGPL-3.0 |
| `axllent/mailpit:v1.24.1` | MIT (development only) |

## Updating this file

Re-run the licence scan whenever a direct dependency is added or upgraded, and update the
tables above. A package's licence must be taken from its installed `package.json`, never assumed.
