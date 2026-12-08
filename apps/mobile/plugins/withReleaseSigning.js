// Expo config plugin: sign Android release builds with the Invoice Maker key.
//
// `expo prebuild` regenerates android/, so the signing setup lives here instead of in
// android/app/build.gradle. The key itself is never in the repository: the path and passwords
// come from Gradle properties, normally ~/.gradle/gradle.properties on the build machine:
//
//   INVOICEMAKER_UPLOAD_STORE_FILE=/absolute/path/invoicemaker-release.keystore
//   INVOICEMAKER_UPLOAD_KEY_ALIAS=invoicemaker
//   INVOICEMAKER_UPLOAD_STORE_PASSWORD=...
//   INVOICEMAKER_UPLOAD_KEY_PASSWORD=...
//
// Without them a release build fails instead of silently using the debug key, because phones
// only accept an update signed with the same key as the installed app.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// invoicemaker-release-signing';

const RELEASE_CONFIG = `
        release { ${MARKER}
            if (project.hasProperty('INVOICEMAKER_UPLOAD_STORE_FILE')) {
                storeFile file(INVOICEMAKER_UPLOAD_STORE_FILE)
                storePassword INVOICEMAKER_UPLOAD_STORE_PASSWORD
                keyAlias INVOICEMAKER_UPLOAD_KEY_ALIAS
                keyPassword INVOICEMAKER_UPLOAD_KEY_PASSWORD
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (src.includes(MARKER)) return cfg;

    // 1. Add a "release" signing config next to the generated "debug" one.
    const debugBlock = /(signingConfigs\s*\{\s*debug\s*\{[^}]*\})/m;
    if (!debugBlock.test(src)) throw new Error('withReleaseSigning: signingConfigs.debug not found in app/build.gradle');
    src = src.replace(debugBlock, `$1${RELEASE_CONFIG}`);

    // 2. Point the release build type at it.
    const releaseType = /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/m;
    if (!releaseType.test(src)) throw new Error('withReleaseSigning: release buildType signingConfig not found');
    src = src.replace(releaseType, `$1signingConfig signingConfigs.release`);

    cfg.modResults.contents = src;
    return cfg;
  });
};
