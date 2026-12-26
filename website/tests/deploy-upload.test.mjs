import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

// Exercise the actual Terminal entry point in an isolated environment. Only
// Node, dirname and the two recording shims are on PATH. Never load credentials.
function release(t, args = [], production = true) {
  const bin = mkdtempSync(join(tmpdir(), 'ada-upload-test-'));
  t.after(() => rmSync(bin, {recursive:true, force:true}));
  const script = fileURLToPath(new URL('../deploy.sh', import.meta.url));
  const trace = join(bin, 'commands');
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
  "pages deploy")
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
  assert.doesNotMatch(commands, /^wrangler (d1 execute|pages functions build)/m);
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

test('a preview receipt cannot trigger GitHub sync', t => {
  const {commands, stderr} = release(t, [], false);
  assert.match(commands, /^wrangler pages deploy /m);
  assert.match(stderr, /production/i);
  assert.doesNotMatch(commands, /^git /m);
});

test('only an explicit migration applies schema updates and it uploads nothing', t => {
  const {commands} = release(t, ['--migrate']);
  assert.match(commands, /^wrangler d1 migrations apply DB --remote/m);
  assert.doesNotMatch(commands, /^(git |wrangler (pages )?deploy)/m);
});
