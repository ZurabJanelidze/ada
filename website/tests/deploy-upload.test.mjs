import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

// Exercise the actual Terminal entry point in an isolated environment. Only
// Node, dirname and the two recording shims are on PATH. Never load credentials.
function release(t, args = [], {production = true, isolated = false} = {}) {
  const bin = mkdtempSync(join(tmpdir(), 'ada-upload-test-'));
  t.after(() => rmSync(bin, {recursive:true, force:true}));
  let script = fileURLToPath(new URL('../deploy.sh', import.meta.url));
  if (isolated) {
    // No release checks, editor catalogue, Python, checker or RH rehearsal.
    const site = join(bin, 'site');
    mkdirSync(join(site, 'tools'), {recursive:true});
    for (const file of ['deploy.sh', 'tools/deploy.mjs', 'tools/d1-receipt.mjs', 'wrangler.jsonc'])
      copyFileSync(new URL('../'+file, import.meta.url), join(site, file));
    script = join(site, 'deploy.sh');
    if (args.includes('--check-rh')) {
      writeFileSync(join(site, 'tools/rh-deploy.mjs'), `
        export async function prepareRH(tmp) {
          if (!tmp.includes('ada-release-')) throw Error('Missing local directory');
          console.log('Prepared offline');
        }
      `);
    } else if (args.includes('--publish-rh')) {
      writeFileSync(join(site, 'tools/rh-upload.mjs'), `
        export async function uploadRH({select, apply}) {
          if (select('SELECT 1')[0][0].n !== 1) throw Error('Unexpected receipt');
          apply('SELECT 2;');
        }
      `);
    } else {
      for (const dir of ['public/editor', 'public/assets', 'worker', 'migrations', 'tests', 'src'])
        mkdirSync(join(site, dir), {recursive:true});
      for (const file of ['public/editor/index.html', 'public/assets/ada-logo.png', 'worker/index.mjs',
                          'README.md', '.gitignore', 'preview.sh'])
        writeFileSync(join(site, file), 'fixture');
    }
  }
  const trace = join(bin, 'commands');
  writeFileSync(trace, '');
  symlinkSync(process.execPath, join(bin, 'node'));
  symlinkSync('/usr/bin/dirname', join(bin, 'dirname'));
  writeFileSync(join(bin, 'offline.cjs'), 'globalThis.fetch = () => process.exit(93);');
  writeFileSync(join(bin, 'git'), `#!/bin/bash
echo "git $*" >> "$TRACE"
case "$1" in
  clone) /bin/mkdir "\${!#}" ;;
  diff) echo website/index.html ;;
esac
`, {mode:0o700});
  writeFileSync(join(bin, 'wrangler'), `#!/bin/bash
echo "wrangler $*" >> "$TRACE"
case "$1 $2" in
  "deploy --dry-run")
    /bin/mkdir -p "$4"
    echo '/* builtins */ env.ASSETS.fetch(request)' > "$4/index.js" ;;
  "pages functions") exit 0 ;;
  "whoami --json") echo '{"loggedIn":true,"authType":"User API Token"}' ;;
  "pages project") echo '[{"Project Name":"ada-library","Git Provider":"No","Project Domains":"ada-library.pages.dev"}]' ;;
  "d1 list") echo '[{"name":"ada-library","uuid":"fake-binding"}]' ;;
  "d1 migrations") exit 0 ;;
  "d1 execute")
    case "$*" in
      "d1 execute DB --remote --command SELECT 1 --json") echo '[{"success":true,"results":[{"n":1}]}]' ;;
      "d1 execute DB --remote --file "*/rh.sql" --yes --json")
        [[ "$(<"$6")" == 'SELECT 2;' ]] || exit 94
        echo '[{"success":true,"results":[]}]' ;;
      *) exit 95 ;;
    esac ;;
  "pages deploy")
    [[ "$*" == "pages deploy public --project-name ada-library --bundle" ]] || exit 96
    [[ -f worker/index.mjs && "$(< public/_worker.js)" == "export { default } from '../worker/index.mjs';" ]] || exit 97
    echo '{"type":"pages-deploy-detailed","environment":"${production ? 'production' : 'preview'}","pages_project":"ada-library","url":"https://example.test"}' > "$WRANGLER_OUTPUT_FILE_PATH" ;;
  *) exit 92 ;;
esac
`, {mode:0o700});
  const run = spawnSync('/bin/bash', [script, ...args], {
    cwd:bin, encoding:'utf8', timeout:30000,
    env:{HOME:bin, TMPDIR:bin, PATH:bin, CI:'1', TRACE:trace,
      ADA_WRANGLER:join(bin, 'wrangler'), ADA_PYTHON:join(bin, 'no-python'),
      NODE_OPTIONS:'--require="' + join(bin, 'offline.cjs') + '"'}
  });
  assert.ifError(run.error);
  assert.equal(run.status, production ? 0 : 1, run.stdout + run.stderr);
  const commands = readFileSync(trace, 'utf8');
  if (!args.includes('--publish-rh')) assert.doesNotMatch(commands, /^wrangler d1 execute/m);
  if (!args.includes('--migrate'))
    assert.doesNotMatch(commands, /^wrangler (whoami|login|pages project|deploy --dry-run|pages functions build)/m);
  return {commands, stdout:run.stdout, stderr:run.stderr};
}

test('ordinary upload goes from the Pages receipt straight to GitHub', t => {
  const {commands, stdout} = release(t);
  assert.ok(stdout.includes('https://example.test'));
  assert.match(commands, /wrangler pages deploy [^\n]*\ngit clone /);
  assert.match(commands, /^git push /m);
  assert.doesNotMatch(commands, /^wrangler d1 migrations/m);
});

test('Cloudflare-only ends with the Pages upload', t => {
  const {commands} = release(t, ['--cloudflare-only']);
  assert.match(commands.trimEnd(), /wrangler pages deploy [^\n]*$/);
  assert.doesNotMatch(commands, /^(git |wrangler d1 migrations)/m);
});

test('GitHub-only pushes the snapshot without contacting Cloudflare', t => {
  const {commands} = release(t, ['--github-only']);
  assert.match(commands, /^git push /m);
  assert.doesNotMatch(commands, /^wrangler /m);
});

test('website upload works without any release checks or catalogue sources', t => {
  const {commands} = release(t, [], {isolated:true});
  assert.match(commands, /^wrangler d1 list --json\nwrangler pages deploy [^\n]*\ngit clone /);
});

test('RH upload only uses the prepared publisher and its database connection', t => {
  const {commands} = release(t, ['--publish-rh'], {isolated:true});
  assert.deepEqual(commands.trim().split('\n').map(cmd=>cmd.split(' ').slice(0,3).join(' ')),
    ['wrangler d1 list', 'wrangler d1 execute', 'wrangler d1 execute']);
  assert.match(commands, /--file .*\/rh\.sql --yes --json/);
});

test('explicit RH preparation cannot trigger a remote command', t => {
  const {commands, stdout} = release(t, ['--check-rh'], {isolated:true});
  assert.equal(commands, '');
  assert.match(stdout, /Prepared offline/);
});

test('a preview receipt cannot trigger GitHub sync', t => {
  const {commands, stderr} = release(t, [], {production:false});
  assert.match(commands, /^wrangler pages deploy /m);
  assert.match(stderr, /production/i);
  assert.doesNotMatch(commands, /^git /m);
});

test('only an explicit migration applies schema updates and it uploads nothing', t => {
  const {commands} = release(t, ['--migrate']);
  assert.match(commands, /^wrangler d1 migrations apply DB --remote/m);
  assert.doesNotMatch(commands, /^(git |wrangler (pages )?deploy)/m);
});
