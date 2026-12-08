# Invoice Maker

Offline invoice generator. It replaces the WordPress "Invoice PDF Page Template" (`resource/template-pdf.php` + `resource/callback.php`).

- **Desktop:** Windows, macOS, Linux (Electron + React)
- **Mobile:** Android and iOS (React Native / Expo)

Both apps work fully offline, store data on the device, and produce the same PDF layout as the old mPDF output.

## Project layout

```
packages/core     Shared logic used by both apps:
                  - data model (types.ts)
                  - totals: gross → service fee → taxable → CGST/SGST/IGST → grand total (calc.ts)
                  - amount in words, Indian (lakh/crore) and international (words.ts)
                  - the invoice PDF HTML template (template.ts)
                  - default company/bank values from callback.php (defaults.ts)
apps/desktop      Electron app. electron/main.cjs = window, data file, PDF export.
apps/mobile       Expo app (expo-router). src/app = screens, src/lib = storage + PDF.
resource/         The original WordPress files, kept for reference.
```

Change the invoice layout in `packages/core/src/template.ts`. Both apps pick it up.

## Setup

Requires Node 20+ (tested with Node 22).

```bash
npm install          # once, from the repo root
npm test             # core unit tests
npm run typecheck    # all packages
```

## Desktop

```bash
npm run desktop                                      # dev mode with hot reload
npm run dist:mac -w @invoicemaker/desktop            # build installers into apps/desktop/release/
npm run dist:win -w @invoicemaker/desktop
npm run dist:linux -w @invoicemaker/desktop
```

Build each OS's installer on that OS (or in CI). Cross-building Windows from macOS needs Wine. The builds are not code-signed yet, so macOS Gatekeeper and Windows SmartScreen will warn on first launch.

Data file: `invoicemaker-data.json` in the app's user-data folder. The exact path is shown in **Settings → Backup**, which also has Export/Import.

## Mobile

```bash
npm run mobile       # starts Expo; press "a" for Android or "i" for iOS
```

For a quick try, open it in **Expo Go** (SDK 58). For real installable builds use EAS:

```bash
cd apps/mobile
npx eas-cli@latest build --platform android --profile preview   # APK
npx eas-cli@latest build --platform ios
```

`npx expo run:android` builds locally, but it needs a JDK 17+ and the Android SDK.

Data file: `invoicemaker-data.json` in the app's private documents folder. Generated PDFs are saved in `Invoices/` there and opened in the share sheet.

## Releasing an update

Every app checks GitHub for a newer version when it starts and every 6 hours (only when online):

| App | What the user sees |
|---|---|
| Windows (installed) | Downloads in the background, then **Restart now** in the sidebar |
| Windows portable, Mac | **Version X is available → Download**, then they replace the app |
| Android | **Update available** banner → **Download and install** → Android's own Update screen |

Updates keep all invoices, clients and settings.

### Publish a new version

1. Note what changed, one line per change.
2. Run, with a version higher than the last one:

   ```sh
   npm run release -- 1.1.0 --notes "Saved clients|LUT shows NA when not set"
   ```

   This sets the version everywhere, runs the tests, builds Windows, Mac and Android, checks the APK is signed with the release key, and puts everything in `release/v1.1.0/`.
3. Publish it, either way:
   - **Automatic:** set `GH_TOKEN` (a GitHub fine-grained token with *Contents: read and write* on `tvhimanshu/InvoiceMaker`) and add `--publish` to the command above.
   - **By hand:** on GitHub, open *Releases → Draft a new release*, use tag `v1.1.0`, paste `RELEASE_NOTES.md` as the description, upload **every** file from `release/v1.1.0/` (including `latest.json` and `latest.yml`) and publish.

The apps read `latest.json` from the newest published release, so a release does nothing until it is published, and the newest one is always what users get.

### Android signing key (important)

Android only installs an update signed with the same key as the installed app. The key is **not** in this repository:

- Keystore and password: `~/.invoicemaker-signing/` (see `README.txt` there)
- Gradle reads them from `~/.gradle/gradle.properties` (`INVOICEMAKER_UPLOAD_*`)

Back both up somewhere safe (company password manager plus an encrypted copy). If the key is lost, phones cannot be updated: users would have to uninstall, which deletes their invoices, and install again. To release from another computer, copy the keystore and those four lines to it.

### Mac

The Mac app is not signed with an Apple Developer ID, so it cannot update itself; users download the new `.dmg` and drag the app into Applications. The first time they open a downloaded copy, macOS may say it "can't be opened" or "is damaged": right-click the app → **Open**, or run `xattr -cr "/Applications/Invoice Maker.app"` in Terminal. An Apple Developer account ($99/year) removes this and enables automatic Mac updates.

## Behaviour compared with the old WordPress form

Kept the same: all fields, the order of the calculation, the PDF layout, the company/bank/LUT details, the terms options and the HSN codes.

Changed:

| Old site | New apps |
|---|---|
| `parseInt` + `Math.ceil`, so decimals were dropped and taxes rounded up | Exact to 2 decimals (paise/cents) |
| Amount in words failed above 9 digits ("overflow") and used lakh/crore for USD | Any size; million/billion for foreign currencies; includes paise/cents |
| Only 3 project lines | Any number of lines |
| CGST, SGST and IGST could all be filled at once | Choose No GST / CGST+SGST / IGST |
| Company, bank and LUT details hardcoded in PHP | Editable in Settings |
| PDF showed "No" for LUT when it was off | Shows "NA" when LUT is off or no LUT number is set |
| "Original for recipient." at the top left | Top right |
| No invoice history; every PDF overwrote one public `invoice.pdf` | Invoices saved locally, with search, duplicate and re-export |
| Bill To typed again for every invoice | Saved clients: pick one to fill all 4 fields; new companies are saved when the invoice is saved; manage them under Clients |
| Emailed every PDF to finance@ | Not done (the apps are offline). Share the PDF from the app instead |

Settings also holds a logo and signature image. The old PDF used `pdflogo.jpg`, `imgh.jpg`, `sign.jpg` and `boderimg.jpg` from the WordPress theme. Copy them from the server and upload them in Settings. Until then, the PDF shows the company name as text and a drawn teal band.
