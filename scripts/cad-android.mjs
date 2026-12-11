#!/usr/bin/env node
// Builds the CAD app and copies it into its Android shell (cad/android), then optionally the APK.
//   node scripts/cad-android.mjs          web build + cap sync
//   node scripts/cad-android.mjs apk      ... + debug APK (cad/android/app/build/outputs/apk/debug)
//   node scripts/cad-android.mjs release  ... + release APK (signed when cad/android/keystore.properties exists)
// The engine (cad/engine/pkg) must be built first: npm run cad:engine.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const cadDir = `${repo}cad`;
const androidDir = `${cadDir}/android`;
const mode = process.argv[2] ?? 'sync';

const run = (cmd, args, cwd, env = process.env) => execFileSync(cmd, args, { cwd, stdio: 'inherit', env });

if (!existsSync(`${cadDir}/engine/pkg/flashcraft_cad_engine_bg.wasm`)) {
  console.error('Missing engine build: run npm run cad:engine first.');
  process.exit(1);
}

run('npm', ['run', 'cad:build'], repo);
run('npx', ['cap', 'sync', 'android'], cadDir);

// cap sync writes plugin paths through the real path of node_modules; when node_modules is a symlink
// (worktrees sharing one install) that path names another checkout. Point it back at the repo's own.
const settings = `${androidDir}/capacitor.settings.gradle`;
writeFileSync(settings, readFileSync(settings, 'utf8').replace(/new File\('(?:\.\.\/)+[^']*?node_modules\//g, "new File('../../node_modules/"));

if (mode === 'apk' || mode === 'release') {
  const env = { ...process.env };
  const studioJdk = '/Applications/Android Studio.app/Contents/jbr/Contents/Home';
  if (!env.JAVA_HOME && existsSync(studioJdk)) env.JAVA_HOME = studioJdk;
  const sdk = `${homedir()}/Library/Android/sdk`;
  if (!env.ANDROID_HOME && existsSync(sdk)) env.ANDROID_HOME = sdk;
  run('./gradlew', [mode === 'apk' ? 'assembleDebug' : 'assembleRelease'], androidDir, env);
  console.log(`APK in ${androidDir}/app/build/outputs/apk/${mode === 'apk' ? 'debug' : 'release'}`);
}
