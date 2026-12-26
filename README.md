# PennyPlan mobile (Android)

The PennyPlan app for Android, built with Expo (React Native). It talks to the same API as the web app
(`penny-plan-backend`, `/v1`). PennyPlan records money; it never holds or moves it.

Rules for working in this repo: [`CLAUDE.md`](./CLAUDE.md). The plan: `../penny-plan/docs/v2/SPEC_MOBILE_APP_Latest.md`.

## Setup

Needs Node 20.19+ and pnpm 10, and the sibling folders `../penny-plan` and `../penny-plan-backend` for
`pnpm api:generate` and `pnpm shared:check`.

```bash
pnpm install
cp .env.example .env     # EXPO_PUBLIC_API_URL: the API the app calls
```

## Run on the Android emulator

1. **Android Studio** (installed): open *Device Manager* and create a virtual device, e.g. a Pixel with a recent
   Android image. To match our target phones, give it 2 GB of RAM (*Edit → Show Advanced Settings → RAM*).
2. Make sure the Android SDK is on your path. In PowerShell (adjust the path if your SDK lives elsewhere):
   ```powershell
   $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
   $env:Path += ";$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\emulator"
   ```
   Set them permanently under *System Properties → Environment Variables* so every terminal has them.
3. Start the API locally (`penny-plan-backend`, `pnpm dev`, port 3000). The emulator reaches your computer's
   `localhost` as `10.0.2.2`, which is what `.env.example` uses.
4. Start the emulator, then:
   ```bash
   npx expo run:android     # or: pnpm android
   ```
   The first run generates the `android/` folder and builds the app with Gradle (several minutes). Later runs are
   quick, and code changes reload instantly while Metro is running. `android/` is generated: never edit it, and it
   is not committed.

A real phone works too: turn on USB debugging, plug it in, run the same command, and set `EXPO_PUBLIC_API_URL` to
your computer's address on the Wi-Fi (not `10.0.2.2`).

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm shared:check                    # copied files vs their manifest and their source repos
npx expo export --platform android   # the bundle compiles
```

## Generated and copied code

- `lib/api/schema.d.ts` is generated from the API's OpenAPI spec: `pnpm api:generate`. Never edit it.
- `lib/messages`, `lib/i18n`, `lib/money.ts`, `lib/debts`, `lib/business`, `lib/tour` and `test/fixtures` are copied
  byte-identical from the web and API repos (`shared-manifest.json`). Never edit them here; change the source and
  run `pnpm shared:pull`.

## Builds

`eas.json` has `development`, `preview` and `production` profiles. Nothing is built in the cloud yet: the Expo
account comes first. Each profile reads `EXPO_PUBLIC_API_URL` from its EAS environment (set it there, not in the
repo).
