// Invoked by deploy.sh. Build one clean snapshot, then publish the same files
// to both destinations. No deployment uses the user's existing Git checkout.
import {
  copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readdirSync, readFileSync, rmSync, writeFileSync
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, join, extname } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import {needsLogin, signIn} from './cloudflare-access.mjs';
import {d1Failure,parseD1Receipt} from './d1-receipt.mjs';

const mode = process.argv[2] || '';
const rhVolumes = new Map([['--publish-rh-i','I'],['--publish-rh-ii','II'],['--publish-rh-iii','III'],['--publish-rh-iv','IV']]);
if (mode === '--pages-zip' && (process.argv.length !== 4 || !/\.zip$/i.test(process.argv[3])))
  throw Error('Usage: bash deploy.sh --pages-zip FILE.zip');
if (mode !== '--pages-zip' && (process.argv.length > 3 || !['', '--check', '--github-only', '--cloudflare-only', '--migrate', '--structure-badges', '--standard-specialisations', '--check-revision', '--revise-theories', '--check-cardinals-s2', '--cardinals-s2','--check-rh','--publish-rh',...rhVolumes.keys(),'--check-category','--publish-category','--check-algebra','--publish-algebra','--check-pointed','--publish-pointed','--check-principles','--publish-principles','--check-logical-principles','--publish-logical-principles','--check-sets','--publish-sets'].includes(mode)))
  throw Error('Unexpected deploy option');
// Ordinary uploads skip audits and proof replay. Refresh a stale editor
// before taking the snapshot so both destinations get the same build.
const websiteUpload = ['', '--cloudflare-only', '--github-only'].includes(mode);
const pagesBundlesWorker = websiteUpload || mode === '--check';
const rhUpload = mode === '--publish-rh' || rhVolumes.has(mode);
const uploadOnly = websiteUpload || rhUpload;
const checks = uploadOnly || mode === '--check-rh' ? null : await import('./release-checks.mjs');
const github = 'https://github.com/ZurabJanelidze/ada.git';
const tmp = mkdtempSync(join(tmpdir(), 'ada-release-'));
const release = join(tmp, 'release');
const repo = join(tmp, 'repo');
const target = mode === '--cloudflare-only' ? release : join(tmp, 'cloudflare');
const pages = join(target, 'public');
const output = join(tmp, 'wrangler.jsonl');
const python = process.env.ADA_PYTHON ||
  (existsSync('/opt/anaconda3/bin/python') ? '/opt/anaconda3/bin/python' : 'python3');
// Reuse an exact previous npx install without another registry lookup.
// A clean machine still gets the pinned release through npm.
function wranglerCommand() {
  if (process.env.ADA_WRANGLER) return [process.env.ADA_WRANGLER];
  const version = '4.92.0', spec = 'wrangler@' + version;
  const cache = join(process.env.npm_config_cache || join(homedir(), '.npm'), '_npx');
  try {
    for (const name of readdirSync(cache)) {
      if (!/^[0-9a-f]{16}$/.test(name)) continue;
      const path = join(cache, name);
      try {
        const packages = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'))._npx?.packages;
        if (packages?.length !== 1 || packages[0] !== spec) continue;
        const dir = join(path, 'node_modules', 'wrangler');
        const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
        const entry = join(dir, 'bin', 'wrangler.js');
        if (manifest.name === 'wrangler' && manifest.version === version && existsSync(entry))
          return [process.execPath, entry];
      } catch { /* Ignore incomplete npm cache entries. */ }
    }
  } catch { /* No readable npm cache. */ }
  return ['npx', '--yes', spec];
}
const wrangler = wranglerCommand();
const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 12);
const read = file => readFileSync(file, 'utf8').trim();
const config = JSON.parse(read('wrangler.jsonc'));
const [db] = config.d1_databases;

function run(argv, cwd, { capture = false, env = {} } = {}) {
  const [exe, ...args] = argv;
  const result = spawnSync(exe, args, {
    cwd, env: { ...process.env, ...env }, encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit'
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const detail = [result.stderr, result.stdout].filter(Boolean).join('\n').trim();
    throw Error(argv.slice(0, 4).join(' ') + ' failed' + (detail ? '\n' + detail : ''));
  }
  return result.stdout?.trim();
}
function wr(args, capture = false, env = {}) {
  return run([...wrangler, ...args], target, { capture, env: {
    WRANGLER_SEND_METRICS: 'false', WRANGLER_OUTPUT_FILE_PATH: output, ...env
  } });
}
const query = args => JSON.parse(wr([...args, '--json'], true));

function refreshEditor() {
  // A prebuilt upload bundle has no builder or editor sources.
  const build = 'tools/build_editor.py', output = 'public/editor/index.html';
  if (!existsSync(build) || !existsSync('src/editor/ADA_Editor_v133.html')) return;
  const built = existsSync(output) ? lstatSync(output).mtimeMs : 0;
  const changed = path => existsSync(path) && lstatSync(path).mtimeMs > built;
  const sources = ['tools', 'src/editor', 'src/search'];
  const layers = ['ada-motion.js', 'ada-face.js', 'ada-streams.js', 'ada-hands.js',
    'ada-gem.js', 'site.css', 'ada-theme.css'].map(name => join('public/assets', name));
  const newer = sources.some(dir => existsSync(dir) && readdirSync(dir).some(name =>
    /\.(py|html|js|css)$/.test(name) && !name.startsWith('.') && changed(join(dir, name))));
  if (built && !newer && !layers.some(changed) && !changed('worker/extend.mjs')) return;
  console.log('Rebuilding the website editor from updated sources…');
  run([python, '-B', build], process.cwd());
}

function snapshot() {
  // Do not package local copies of earlier releases, accounts or preview state.
  const allowed = {
    public: 'html css js png jpg webp svg woff woff2 txt json ada tex pdf zip ico webmanifest',
    src: 'html css js py png jpg webp svg json ada tex pdf zip in sty cls txt woff woff2 ttf otf',
    tools: 'py js mjs sh css', tests: 'js mjs py json', worker: 'js mjs json', migrations: 'sql'
  };
  function include(path, tree) {
    const file = lstatSync(path);
    if (file.isDirectory()) {
      for (const name of readdirSync(path)) {
        if (name.startsWith('.') || ['node_modules', '__pycache__'].includes(name)) continue;
        if (path === 'tools' && name === 'portable.py') continue;
        include(join(path, name), tree);
      }
      return;
    }
    if (!file.isFile()) throw Error('Refusing to copy a link or device: ' + path);
    if (tree && !allowed[tree].split(' ').includes(extname(path).slice(1)) &&
        !/^public\/assets\/notebook-tex\/v1\/(?:core|compiler|packages)\.bin$/.test(path) &&
        !['public/_headers', 'public/_redirects','tools/revision/vocabulary.json','tools/revision/templates.json'].includes(path) &&
        !(path === 'tests/benchmark_iris_report.html' && read(path).includes('id="data">/*DATA*/</script>')))
      throw Error('Unexpected release file. Review it before deploying: ' + path);
    if (!websiteUpload && tree === 'public' && file.size > 25 * 1024 * 1024)
      throw Error('Oversized static file: ' + path);
    mkdirSync(join(release, dirname(path)), { recursive: true });
    copyFileSync(path, join(release, path));
  }
  if (mode === '--cloudflare-only') {
    // No source tree, tests, migrations or GitHub snapshot are needed here.
    for (const tree of ['public', 'worker']) include(tree, tree);
    return;
  }
  for (const tree of Object.keys(allowed)) include(tree, tree);
  for (const file of ['README.md', 'deploy.sh', 'preview.sh', 'wrangler.jsonc', '.gitignore']) include(file);
  if (!websiteUpload) inspectSnapshot();
  if (mode === '--github-only') return;
  mkdirSync(target);
  const files = websiteUpload ? ['public', 'worker'] : ['public', 'worker', 'migrations', 'wrangler.jsonc'];
  for (const path of files)
    cpSync(join(release, path), join(target, path), { recursive: true });
}

function inspectSnapshot() {
  const {staleSearchModules} = checks;
  const published = JSON.parse(read(join(release,'src/editions.json'))).map(entry => entry.id);
  for (const file of ['public/index.html', 'public/editor/index.html', 'public/workspace.html',
      'public/libraries.html', 'public/assets/libraries.js', 'public/assets/libraries.css',
      'worker/libraries.mjs', 'migrations/0016_libraries.sql', 'tests/backend-libraries.test.mjs',
      'worker/workspace-source.mjs', 'tools/workspace-source.mjs', 'migrations/0017_workspace_sources.sql',
      'tests/backend-large-source.test.mjs', 'tests/workspace-source-limit.test.mjs',
      'tools/editor_workspace_confirmations.js', 'worker/draft-confirmations.mjs',
      'migrations/0018_draft_confirmations.sql', 'tests/backend-confirmations.test.mjs',
      'tests/browser-confirmations.js', 'tests/editor-inheritance-removal.js',
      'worker/theory-split.mjs', 'worker/split-plan.mjs', 'worker/split-core.mjs', 'migrations/0019_theory_splits.sql',
      'public/assets/split-graph.js', 'public/assets/split-graph-worker.js',
      'public/assets/theory-splitter.js', 'public/assets/theory-splitter.css', 'public/assets/split-check.js',
      'tests/backend-split.test.mjs', 'tests/split-core.test.mjs', 'tests/browser-split.js', 'tests/split-check.js', 'tests/splitter-ui.js',
      'public/milo.html', 'public/assets/milo.css', 'public/assets/milo-storage.js',
      'worker/milo-model.mjs','migrations/0015_milo_models.sql','tools/build_milo_validation.py', 'public/assets/milo-page.js', 'public/assets/milo.js', 'public/assets/milo-train.js', 'public/assets/milo-theorems.js',
      'tools/milo.js', 'tools/editor_milo.py', 'tools/editor_milo.js', 'tools/build_milo_catalogue.py',
      'src/search/ada_milo.py', 'src/search/ada_milo_catalogue.py',
      'public/masterclass.html', 'public/assets/masterclass.js', 'public/assets/masterclass-ferries.js',
      'public/assets/masterclass-abstraction.js', 'public/assets/masterclass-witnesses.js',
      'public/assets/masterclass-naming.js', 'public/assets/masterclass-classical.js', 'public/assets/masterclass-adjunction.js',
      'public/manual.html','public/assets/manual.js','public/assets/manual.css','tools/build_manual.py',
      'public/kernel.html','public/assets/kernel.css','public/assets/kernel.js',
      'public/deduction.html','public/assets/deduction.css','public/assets/deduction.js',
      'src/manual.html','src/manual_start.html','src/manual_views.html','src/manual_core.html',
      'src/manual_lab.html','src/manual_practice.html',
      'tools/editor_languages.py','tools/editor_languages.js','tools/editor_languages.css',
      'tools/editor_reference.js','tools/editor_reference.css','tools/commands_manuscript.js',
      'tools/commands_proof.js','tools/commands_math.js','tools/commands_legacy.js',
      'tools/expression_model.js','tools/expression_target.js','tools/expression_graph.js',
      'tools/expression_tree.js','tools/expression_tree.css','tests/editor-expression-tree.js','tests/editor-expression-bullets.js','tests/expression-model.test.mjs',
      'tools/editor_notebook.py','tools/editor_notebook.js','tools/editor_notebook.css',
      'tools/notebook_paper.py','tools/notebook_paper.js','tools/notebook_mapping.py','tools/notebook_typing.js',
      'tools/notebook_sentence.py','tools/notebook_sentence.js','tools/notebook_selection.js',
      'tools/manual_lines.py','tools/manual_lines.js','tests/editor-notebook-manual-lines.js','tests/editor-notebook-soft-bullets.js',
      'tests/editor-notebook-sentence-edit.js','tests/editor-notebook-selection.js',
      'tools/notebook_latex.js','tools/notebook_caret.js','tools/notebook_completions.js',
      'tools/notebook_suggestions.js','tools/notebook_native.py','tools/notebook_native.js',
      'tools/notebook_tex.js','tools/editor_xy.py','tools/notebook_server.py',
      'tools/editor_infer_with.js','tools/editor_infer_with.py',
      'tools/notebook_online.js','tools/notebook_online.css','tools/build_notebook_tex.py',
      'public/assets/notebook-tex/compile.js',
      ...['manifest.json','index.js','engine.js','tar.js','imports.js','packs.js','compiler.bin','core.bin','packages.bin','NOTICE.txt'].map(name=>'public/assets/notebook-tex/v1/'+name),
      ...['pdf.js','pdf.worker.js','LICENSE.txt'].map(name=>'public/assets/notebook-tex/pdfjs-6.5.438/'+name),
      'public/tutorial.html', 'public/assets/tutorial.css', 'public/assets/tutorial.js',
      'public/assets/tutorial-course.js', 'public/assets/tutorial-check.js', 'public/assets/tutorial-logic.js',
      'public/assets/tutorial-project.js', 'public/why.html', 'public/assets/why.css', 'public/assets/katex.js', 'public/assets/katex.css',
      'public/publication.html', 'public/privacy.html', 'public/terms.html', 'public/404.html', 'public/assets/workspace.js', 'public/assets/cloud-editor.js',
      'public/assets/proof-badge.css','public/assets/proof-badge.js','public/assets/catalogue-badges.css',
      'public/assets/ada-help/chat.js','public/assets/ada-help/chat.css','public/assets/ada-help/voice.js',
      'public/assets/ada-help/search.js','public/assets/ada-help/worker.js',
      'public/assets/ada-help/casual.js','public/assets/ada-help/platform.js',
      'public/assets/ada-help/technical.js','public/assets/ada-help/explain.js',
      'public/assets/messages.js','public/assets/messages.css','worker/messages.mjs','migrations/0012_ada_messages.sql',
      'public/structure.html','public/assets/structure-badge.css','public/assets/structure-badge.js',
      'public/assets/structure-guide.css','public/assets/structure-guide.js',
      'tools/editor_structure.js','tools/structure-lines.js','tools/structure-scan.mjs','tools/structure_scan.py',
      'tools/structure-backfill.mjs','worker/structure.mjs','worker/standard-editions.json','migrations/0014_structure_badges.sql',
      'public/map.html','public/assets/map-space.css','public/assets/map-space.js',
      'public/arguments.html','public/assets/argument-map.css','public/assets/argument-map.js',
      'public/assets/argument-space.js','public/assets/argument-graph.js','public/assets/argument-loader.js',
      'public/assets/argument-worker.js','public/assets/argument-parser.js','public/assets/argument-model.js',
      'public/assets/argument-chart.js','public/assets/argument-chart.css','public/assets/argument-runtime.js',
      'public/assets/argument-complexity.js','public/assets/argument-measure.js','tools/build_argument_runtime.py',
      'tools/editor_complexity.py','tools/editor_complexity.js','tools/editor_complexity.css',
      'tools/depth_view.py','tools/depth_display.js','tools/depth_labels.py','tools/depth_labels.js',
      'tools/editor_depth_view.js','tools/editor_depth_dialog.js','tools/editor_depth_view.css',
      'tools/editor_observations.js','tools/depth_references.js',
      'tests/editor-depth-classification.js','tests/publication-depth.js',
      'tests/definition-ink.test.mjs','tests/editor-definition-ink.js',
      'tests/editor-observation-export.js','tests/publication-observation-export.js',
      'tests/editor-observation-confirmations.js','tests/editor-observation-editing.js',
      'tests/editor-selective-confirmations.js','tests/editor-confirmed-activity.js',
      'tests/editor-principles-scores.js','tests/editor-structure-comments.js','tests/editor-notebook-delete.js',
      'tools/writer_square.py','tools/writer_square_source.py','tools/writer_square_tex.py',
      'tests/editor-source-leo-square.js','tests/editor-leo-square.js','tests/publication-leo-square.js',
      'tools/leo_spacing.py','tools/leo_labels_tex.py','tests/editor-leo-spacing.js','tests/editor-leo-observations.js',
      'tests/editor-leo-quantifiers.js','tests/editor-leo-labels.js','tests/publication-leo-labels.js',
      'tests/editor-leo-next-assumption.js','tests/editor-grouped-conjunction.js','tests/grouped-conjunction.test.mjs',
      'tools/argument_regulations.js','tools/argument_regulations.py','tools/argument_expressions.py',
      'tools/argument_ui.js','tools/argument_ui.css','tools/argument_ui.py','tools/argument_display.py','tools/leo_rewrite.js',
      'tests/argument-regulations.test.mjs','tests/editor_argument_expressions.py','tests/editor-argument-display.js',
      'tests/editor-argument-ui.js','tests/editor-argument-rewrite.js','tests/editor-notebook-wordmark.js',
      'tests/editor-notebook-proof-start.js','tests/editor-notebook-remove-proof.js','tests/editor-notebook-default.js',
      'tests/editor-notebook-depth-aliases.js','tests/editor-notebook-splash.js','tests/editor-notebook-blank-qed.js',
      'tests/editor-notebook-reading-warning.js','tests/editor-leo-authored.js',
      'tests/editor-notebook-proof-commands.js','tests/editor-notebook-empty-lines.js','tests/editor-notebook-this-shows.js','tests/editor-argument-proof-commands.js','tests/editor-notebook-fitch-squares.js',
      'tools/leo_fitch.js','tools/leo_fitch.css','tools/leo_fitch.py','tests/editor-notebook-fitch-views.js',
      'tools/leo_fitch_languages.js','tools/leo_fitch_search.js','tools/leo_fitch_controls.js',
      'tools/leo_reading.js','tools/notebook_ink.js','tests/editor-notebook-leo-ink.js','tests/editor-notebook-round-labels.js',
      'tools/performance_monitor.js','tools/performance_monitor.css','tools/performance_history.js',
      'tools/performance_traffic.js','tools/performance_work.js','tests/editor-performance-monitor.js',
      'tests/monitor-traffic.test.mjs','tests/performance-work.test.mjs',
      'tools/leo_fitch_ink.js','tools/leo_goal_insert.js','tests/editor-leo-goals.js','tests/editor_goal_entries.py',
      'tests/editor-notebook-goals-insert.js','tests/editor-notebook-proof-icons.js',
      'tools/conjunction_plan.py','tools/grouped_conjunction.py','tests/editor_grouped_conjunction.py',
      'tools/paragraph_indent.py','tests/editor-paragraph-indent.js',
      'tests/editor-leo-settings.js','tests/editor-leo-law.js','tests/editor-reference-preview.js',
      'tests/editor-notebook-caret.js','tests/editor-notebook-raw-spacing.js',
      'tests/editor-inline-spacing.js','tests/editor-notebook-arrows.js','tools/step_syntax.py','tools/verification_steps.js',
      'public/assets/colon-fit.js','public/assets/colon-fit.css','tools/colon_layout.py','tools/colon_layout.js',
      'tests/editor-colon-layout.js','tests/editor-colon-source.js','tests/editor-role-labels.js',
      'tests/editor-chart-labels.js','tests/editor-observation-views.js','tests/inherited-ranks.js',
      'tools/editor_revision.js','tools/editor_shorter.js','tools/editor_shorter.py',
      'tests/editor-revise-all.js','tests/editor-revise-inherited.js','tests/revision_trace.py',
      'tests/editor-complexity.js','tests/editor-depth.js','tests/argument_depth.py','tools/argument_measure.py','tests/argument-complexity.test.mjs','tests/argument-complexity.js',
      'tools/build_argument_parser.py','tests/argument-map.js','tests/argument-model.test.mjs',
      'tests/argument-graph.test.mjs','tests/argument-loader.test.mjs','tests/editor-argument-mapper.test.mjs',
      'public/assets/map-sections.js','public/assets/map-routes.js',
      'public/assets/edition-stats.js', 'public/assets/publication-reader.js', 'public/assets/reader-origins.js', 'public/assets/fitch.css', 'public/assets/contexts.js',
      'public/assets/publication-checker.js', 'public/assets/reader-model.js', 'public/assets/reader-display.js',
      'tools/logic_convention.js','tools/logic_convention.py','tools/logic_convention.css',
      'tools/manuscript_writer.py','tools/writer_profiles.js','tools/writer_sentences.js','tools/writer_implications.js',
      'tools/native_writer.py','tools/native_writer.js','tools/native_transcript.js',
      'tests/editor-native-writer.js','tests/writer-implications.test.mjs','tests/logic-convention.test.mjs','tests/editor-logic-convention.js',
      'public/assets/publication-export.js', 'public/assets/ada-logo.png',
      'public/assets/python-export-v54.js', 'public/assets/python-export-v55.js', 'public/assets/python-export-v57.js', 'public/assets/python-export-v58.js', 'public/assets/python-export-v59.js', 'public/assets/python-export-v60.js', 'public/assets/python-export-v61.js', 'public/assets/python-export-v62.js', 'public/assets/python-export-v63.js', 'public/assets/python-export-v64.js', 'public/assets/python-export-v65.js',
      'public/assets/python-export.js', 'tools/build_python_export.py', 'tools/python_archive.py',
      'src/search/ada_search.py', 'src/search/ada_anna.py', 'src/search/ada_cole.py', 'src/search/ada_lisa.py',
      'src/search/ada_jake.py', 'src/search/ada_iris.py', 'src/search/ada_tess.py',
      'public/assets/tess-avatar.png', 'public/assets/portraits/tess.webp', 'public/assets/portraits/tess-sm.webp', 'public/assets/portraits/tess-smile.webp',
      'public/assets/iris-avatar.png', 'public/assets/portraits/iris.webp', 'public/assets/portraits/iris-sm.webp', 'public/assets/portraits/iris-smile.webp',
      'src/search/ada_saturation.py', 'src/search/ada_cooperate.py', 'tools/editor_cooperate.js', 'tools/build_search.py', 'tools/core_runtime.py',
      'tools/editor_engines.py', 'tools/editor_engines.css', 'tools/editor_timer.js',
      'tools/editor_kernels.py', 'tools/editor_kernels.js', 'tools/editor_fresh_names.py', 'tools/editor_rewrite.py', 'src/editor/ada_v54.py', 'src/editor/ada_v55.py', 'src/editor/ada_v57.py', 'src/editor/ada_v58.py', 'src/editor/ada_v59.py', 'src/editor/ada_v60.py', 'src/editor/ada_v61.py', 'src/editor/ada_v62.py', 'src/editor/ada_v63.py', 'src/editor/ada_v64.py', 'src/editor/ada_v65.py', 'tools/empty_assumption.py', 'tools/earlier_closure.py', 'tools/section_numbers.py', 'tools/section_numbers.js', 'tests/goal_kernel_v61.py', 'tests/closure_kernel_v62.py',
      'tests/search_closure_v62.py', 'tests/editor_closure_v62.py', 'tests/editor-closure-v62.js',
      'tests/closure_kernel_v63.py', 'tests/search_closure_v63.py', 'tests/editor_closure_v63.py', 'tests/editor-closure-v63.js',
      'tests/closure_kernel_v64.py', 'tests/editor_closure_v64.py', 'tests/editor-argument-closure-v64.js',
      'tools/section_runtime.py', 'tools/section_scopes.py', 'tools/section_dependencies.py', 'tools/section_search.py',
      'tests/extraction_kernel_v65.py', 'tests/section_search_v65.py', 'tests/section_replay_v65.py',
      'tests/section-numbers.test.mjs', 'tests/editor-section-numbering.js',
      'tools/editor_lens.js', 'tools/editor_lens.css', 'src/editor/proof_lens.html',
      'tools/editor_discovery.py', 'tools/editor_discovery.js', 'tools/editor_discovery.css',
      'tools/editor_checks.py', 'tools/editor_checks.js', 'tools/editor_without_boolean.py',
      'tools/editor_single.js', 'tools/editor_single.css',
      'tools/editor_ranges.py', 'tools/editor_ranges.js',
      'tools/editor_navigation.js', 'tools/editor_navigation.css', 'tools/editor_axioms.js', 'tools/editor_toolbar.js', 'tools/editor_toolbar.css',
      'tools/editor_origins.js','tools/editor_strategies.py','tools/editor_strategies.js','tools/editor_strategies.css','public/strategies/index.html',
      'worker/checker-versions.mjs', 'worker/kernel-sources.json',
      'worker/python.mjs','worker/replay.mjs','worker/runtime.json','worker/zip.mjs',
      'tools/build_strategy_validation.py','worker/strategy-validation.mjs','tools/build_declarations.py',
      'tools/build_reader_origins.py','tools/reader_origins.js',
      'worker/edition-changes.mjs','tools/editor_import_updates.js','tools/proof_identity.js',
      'worker/proof-origins.mjs','migrations/0011_publication_origins.sql',
      'migrations/0009_publication_deductions.sql','migrations/0010_publication_deletion.sql',
      'migrations/0008_publication_python.sql','worker/index.mjs', 'worker/declarations.mjs', 'worker/builtins.json', 'worker/google-client.json', 'migrations/0001_library.sql', 'migrations/0002_google.sql', 'migrations/0003_publication_proofs.sql',
      'migrations/0004_publication_contexts.sql', 'migrations/0005_publication_covers.sql',
      'migrations/0006_publication_acknowledgements.sql', 'migrations/0007_publication_series.sql', 'public/assets/cover.css',
      'public/assets/checker-version.js','worker/checker.json','tools/deploy.mjs',
      'tools/release-checks.mjs','tools/cloudflare-access.mjs','tools/import_context.py','tools/revision-deploy.mjs','tools/standard-deploy.mjs',
      'tools/d1-receipt.mjs','tools/rh-upload.mjs','tools/rh-editions.mjs','tools/rh-sql.mjs',
      'tools/rh-deploy.mjs','tools/rh-package.mjs','tools/rh-insert.mjs','tools/rh-plan.mjs','tools/rh-verify.py','tests/rh-rehearsal.mjs',
      'tools/category-deploy.mjs','tools/category-insert.mjs','tools/principles-source.mjs','tests/principles-rehearsal.mjs',
      'tools/sets-source.mjs','tests/sets-rehearsal.mjs',
      ...['automatic.py','certify.mjs','certify-runtime.mjs','certify-v65.mjs','certify-strategy.mjs','certify.py','revise.py','notation.py',
        'shorten.py','shorten-plan.mjs','shorten-write.py','shorten-dependency.py','vocabulary.json','templates.json']
        .map(file=>'tools/revision/'+file)]) {
    if (!existsSync(join(release, file))) throw Error('Missing release file: ' + file);
  }
  const reader = read(join(release, 'public/publication.html'));
  if (!reader.includes('href="assets/fitch.css') || !read(join(release, 'public/assets/fitch.css')).includes('.fitchScope'))
    throw Error('The publication reader is missing the Fitch layout.');
  const proofBuild = createHash('sha256');
  for (const asset of ['reader-model.js','publication-checker.js'])
    proofBuild.update(readFileSync(join(release,'public/assets',asset)));
  const checkerVersion = proofBuild.digest('hex');
  const fingerprints = JSON.parse(read(join(release,'worker/checker.json')));
  const marker = read(join(release,'public/assets/checker-version.js'));
  const editorPath = join(release,'public/editor/index.html');
  let editor = read(editorPath);
  const versions = JSON.parse(marker.match(/window\.adaCheckerVersions=(\{[^;]+\});/)?.[1] || '{}');
  if (fingerprints.version !== checkerVersion || fingerprints.kernels?.['53'] !== checkerVersion ||
      !marker.includes(`window.adaCheckerVersion='${checkerVersion}'`) || !editor.includes(marker))
    throw Error('Regenerate the publication checker with python3 -B tools/build_editor.py.');
  const searchSource = file => readFileSync(join(release,'src/search',file),'utf8');
  const stale = staleSearchModules(editor, searchSource);
  if (stale.length) {
    // Build from this snapshot only. Leave the working editor and published
    // proof checker alone, even if another editor build is in progress.
    console.log('Refreshing interactive search in the release copy: ' + stale.join(', '));
    run([python, '-B', 'tools/build_search.py'], release);
    editor = read(editorPath);
    const remaining = staleSearchModules(editor, searchSource);
    if (remaining.length) throw Error('Search rebuild did not update ' + remaining.join(', '));
  }
  const picker = editor.match(/<select id="searchEngine"[^>]*>([\s\S]*?)<\/select>/)?.[1] || '';
  const dispatch = editor.match(/<script id="language-source"[^>]*>([\s\S]*?)<\/script>/)?.[1] || '';
  if (!['leo', 'anna', 'cole', 'lisa', 'jake', 'iris', 'tess'].every(id => picker.includes(`<option value="${id}">`) &&
      dispatch.includes(`from ada_${id === 'leo' ? 'search' : id} import propose`)) ||
      !editor.includes('function streamEngine('))
    throw Error('Rebuild the editor with the proof engine selector using python3 -B tools/build_editor.py.');
  if (!editor.includes('originSeal') || !editor.includes('packOrigins('))
    throw Error('Rebuild the editor to include automatic proof attribution with python3 -B tools/build_editor.py.');
  const runtime = JSON.parse(read(join(release,'worker/runtime.json')));
  if (editor.includes('id="boolean-source"') || editor.includes('id="boolean-package"') || runtime['ADA_Boolean.py'])
    throw Error('Rebuild the core-only editor with python3 -B tools/build_editor.py.');
  const core = editor.split('<script id="ada-source" type="text/plain">')[1]?.split('</script>')[0];
  if (!core || core !== runtime['ada.py']) throw Error('Rebuild the Python runtime with python3 -B tools/build_editor.py.');
  const extra = JSON.parse(read(join(release,'worker/kernel-sources.json')));
  const integrity = JSON.parse(editor.match(/window\.adaCheckerIntegrity=(\{[^;]+\});/)?.[1] || '{}');
  const checkAsset = name=>{
    const bytes = readFileSync(join(release,'public/assets',name+'.js'));
    if (integrity[name] !== 'sha256-'+createHash('sha256').update(bytes).digest('base64'))
      throw Error('Rebuild '+name+' with python3 -B tools/build_editor.py.');
    return bytes;
  };
  const model = checkAsset('reader-model');
  for (const version of ['53','54','55','57','58','59','60','61','62','63','64','65']) {
    const legacy = version==='53';
    const tag = '<script id="ada-source-v'+version+'" type="text/plain">';
    const embedded = legacy ? core : editor.split(tag)[1]?.split('</script>')[0];
    const source = legacy ? runtime['ada.py'] : extra[version];
    const bytes = checkAsset(legacy ? 'python-export' : 'python-export-v'+version);
    // Decode the generated Blob and its JSON runtime as data. Never execute
    // the export script or infer its kernel from the filename alone.
    const worker = JSON.parse(bytes.toString().split('const script=new Blob([')[1]?.split("],{type:'text/javascript'});")[0]);
    const payload = worker.split('    await check({"packed":')[1]?.split(');\n')[0];
    const bundled = JSON.parse('{"packed":'+payload).sources['ada.py'];
    const exportDigest = createHash('sha256').update(model).update(bytes).digest('hex');
    if (legacy && !marker.includes(`window.adaLegacyPythonVersion='${exportDigest}'`))
      throw Error('Rebuild the v53 Python export and its split checker pin with python3 -B tools/build_editor.py.');
    const digest = legacy ? checkerVersion : exportDigest;
    if (!embedded || embedded!==source || bundled!==source ||
        (!legacy && source!==readFileSync(join(release,'src/editor/ada_v'+version+'.py'),'utf8').replace(/\r\n?/g,'\n')) ||
        digest!==fingerprints.kernels[version] || digest!==versions[version])
      throw Error('Rebuild the editor and publishing worker for ada.py v'+version+' with python3 -B tools/build_editor.py.');
  }
  const builtins = JSON.parse(read(join(release, 'worker/builtins.json')));
  if (JSON.stringify(published) !== JSON.stringify(builtins.map(b => b.id)))
    throw Error('Rebuild the publication catalogue from src/editions.json.');
  const staticData = read(join(release, 'public/data/catalogue.js'));
  const catalogue = staticData.match(/^window\.THEORIES=(.*);$/m);
  if (!catalogue || JSON.stringify(JSON.parse(catalogue[1]).map(b => b.slug)) !== JSON.stringify(published))
    throw Error('Rebuild the reader and search index with tools/catalogue.py.');
  for (const entry of builtins) {
    for (const format of (entry.legacy ? ['ada'] : ['ada', 'pdf', 'zip'])) {
      const file = entry.path.replace(/\.ada$/, '.' + format);
      if (!existsSync(join(release, 'public', file))) throw Error('Missing download: ' + file);
    }
  }
  const approvedFiles = {
    downloads: builtins.flatMap(b => ['ada','pdf','zip'].map(ext => b.path.split('/').pop().replace(/\.ada$/, '.' + ext))),
    data: ['catalogue.js', ...published.map(id=>id+'.js')],
    theories: published.map(id=>id+'.html')
  };
  for (const [dir, names] of Object.entries(approvedFiles)) {
    // Account publications live in D1. There may be no bundled files at all.
    const folder = join(release,'public',dir);
    const files = existsSync(folder) ? readdirSync(folder) : [];
    if (names.length !== files.length || !files.every(f=>names.includes(f)))
      throw Error('Check for missing or retired files in public/'+dir);
  }
  const embedded = read(join(release,'public/editor/index.html')).match(/id="library-editions">([^<]+)<\/script>/);
  if (!embedded || JSON.stringify(Object.keys(JSON.parse(embedded[1]))) !== JSON.stringify(published))
    throw Error('Rebuild the editor to match the current Lab.');
}

function pushGitHub() {
  console.log('Syncing the website/ directory on GitHub…');
  // No checkout, no execution of remote repository files and no force push.
  const git = (...args) => run(['git', ...args], repo, { capture: true });
  run(['git', 'clone', '--quiet', '--depth=1', '--single-branch', '--branch', 'main',
    '--no-checkout', github, repo], tmp);
  const marker = 'website/.ada-release';
  const matches = git('ls-tree', '--name-only', 'HEAD').split('\n').filter(x => /^website$/i.test(x));
  git('read-tree', 'HEAD');
  const fingerprint = () => hash(git('ls-files', '--stage', '--', 'website/', ':!website/.ada-release'));
  if (matches.length) {
    if (matches.join() !== 'website' ||
        git('ls-tree', '--name-only', 'HEAD', '--', marker) !== marker ||
        git('show', 'HEAD:' + marker) !== 'ADA Library ' + fingerprint()) {
      throw Error('The GitHub website/ directory has independent changes. Review and merge them before syncing.');
    }
  }
  cpSync(release, join(repo, 'website'), { recursive: true });
  git('add', '-A', '-f', '--', 'website/');
  writeFileSync(join(repo, marker), 'ADA Library ' + fingerprint() + '\n');
  git('add', '-f', '--', marker);
  if (!git('diff', '--cached', '--name-only')) {
    console.log('GitHub already has this release.');
    return;
  }
  git('-c', 'user.name=Mathematical Theory Lab [ADA]', '-c', 'user.email=release@ada.invalid',
    'commit', '--quiet', '-m', 'Publish the Mathematical Theory Lab [ADA] website');
  run(['git', 'push', 'origin', 'HEAD:refs/heads/main'], repo);
  console.log('GitHub updated at https://github.com/ZurabJanelidze/ada/tree/main/website');
}

function writePagesConfig() {
  // This copy lives in the release's private staging directory.
  writeFileSync(join(target, 'wrangler.jsonc'), JSON.stringify({
    name: config.name, compatibility_date: config.compatibility_date,
    pages_build_output_dir: './public', d1_databases: [db], send_metrics: false
  }, null, 2));
}

// Use the same module for Wrangler preview and Cloudflare Pages advanced mode.
// The Worker routes non-API requests to env.ASSETS. Pages can serve these directly.
function buildPages() {
  if (pagesBundlesWorker) {
    // Wrangler bundles this entry in the Pages upload itself. The Worker
    // source stays outside the static asset directory.
    writeFileSync(join(pages, '_worker.js'), "export { default } from '../worker/index.mjs';\n");
  } else {
    // A standalone ZIP or maintenance release needs the self-contained script.
    wr(['deploy', '--dry-run', '--outdir', join(tmp, 'bundle')]);
    const bundle = read(join(tmp, 'bundle/index.js')).replace(/^\/\/# sourceMappingURL=.*$/gm, '');
    inspectBundle(bundle);
    writeFileSync(join(pages, '_worker.js'), bundle);
  }
  writeFileSync(join(pages, '_routes.json'), JSON.stringify({
    version: 1, include: ['/api/*'], exclude: []
  }) + '\n');
  writePagesConfig();
  if (mode === '--check' || mode === '--pages-zip') {
    wr(['pages', 'functions', 'build', '--project-directory', target,
      '--build-output-directory', pages, '--outdir', join(tmp, 'pages-validation')]);
    if (mode === '--check') inspectBundle(read(join(tmp, 'pages-validation/_worker.js')));
  }
}

function inspectBundle(bundle) {
  if (!bundle.includes('env.ASSETS.fetch(request)') || !bundle.includes('builtins'))
    throw Error('The Worker needs the catalogue and a static asset fallback.');
}

function pagesZip(file) {
  const zip = join(tmp, 'pages.zip');
  run(['zip', '-q', '-9', '-r', zip, '.'], pages);
  copyFileSync(zip, file);
  console.log('Pages upload bundle written to ' + file + ' (' + lstatSync(file).size + ' bytes)');
}

// Pages needs the database UUID for the runtime binding. An upload never
// reads publication rows, applies migrations or rewrites saved editions.
const auth = {
  login: args => wr(args),
  interactive: process.stdin.isTTY && !process.env.CI &&
    !['CLOUDFLARE_API_TOKEN','CLOUDFLARE_API_KEY','CF_API_TOKEN','CF_API_KEY'].some(key => process.env[key])
};
function inspectAccount() {
  checks.checkAccess({...auth, whoami: () => query(['whoami'])});
  const project = query(['pages', 'project', 'list']).find(p => p['Project Name'] === config.name);
  if (!project || project['Git Provider'] !== 'No')
    throw Error('Expected the existing Direct Upload project ' + config.name + ' in this Cloudflare account.');
}

function configureCloudflare() {
  if (!uploadOnly) inspectAccount();
  // The committed configuration intentionally uses a dummy DB UUID.
  // A captured JSON command cannot start Wrangler's browser login. If
  // the cached session expires, retry only this read, never a remote write.
  function databases() {
    try { return query(['d1', 'list']); }
    catch (error) {
      if (!uploadOnly || !needsLogin(error)) throw error;
      signIn(auth);
      return query(['d1', 'list']);
    }
  }
  let id;
  try { id = databases().find(x => x.name === db.database_name)?.uuid; }
  catch (error) {
    if (!/authentication error|code:\s*10000|permission denied/i.test(error.message)) throw error;
    throw Error('Cloudflare refused D1 access. Check that the Cloudflare account or API token has D1 edit access for ADA. No deployment was uploaded.');
  }
  if (!id) throw Error('Missing D1 database ' + db.database_name + ' in this Cloudflare account.');
  // Write a temporary production config only. Never place account data in Git or assets.
  db.database_id = id;
  writePagesConfig();
}

function migrate() {
  mkdirSync(pages, {recursive: true});
  cpSync('migrations', join(target, 'migrations'), {recursive: true});
  writePagesConfig();
  configureCloudflare();
  console.log('Applying database migrations…');
  wr(['d1', 'migrations', 'apply', 'DB', '--remote'], false, { CI: 'true' });
}

function deployCloudflare(configured=false) {
  if(!configured)configureCloudflare();
  console.log('Uploading the website to Cloudflare Pages…');
  // Run outside any Git checkout. Omitting --branch targets the configured production branch.
  wr(['pages', 'deploy', 'public', '--project-name', config.name, pagesBundlesWorker ? '--bundle' : '--no-bundle']);
  const entries = read(output).split('\n').map(line => JSON.parse(line));
  const deployment = entries.findLast(x => x.type === 'pages-deploy-detailed');
  if (!deployment || deployment.environment !== 'production' || deployment.pages_project !== config.name)
    throw Error('Cloudflare did not confirm a production deployment. Review the Wrangler output before retrying.');
  console.log('Cloudflare accepted the production upload at ' + deployment.url);
}

// Explicit opt-in only. Ordinary deployments never read manuscript rows.
// Keep Wrangler diagnostics and private results out of output and Git.
async function deployStructureBadges(){
  const {backfillStructure,verifyScanner}=await import(join(release,'tools/structure-backfill.mjs'));
  await verifyScanner(python,tmp);
  configureCloudflare();
  // Only the badge migration is in scope. Do not apply unrelated pending
  // changes from other maintenance sessions.
  console.log('Applying the structure badge migration…');
  db.migrations_dir='badge-migration';
  mkdirSync(join(target,db.migrations_dir));
  const file='0014_structure_badges.sql';
  copyFileSync(join(release,'migrations',file),join(target,db.migrations_dir,file));
  writePagesConfig();
  wr(['d1','migrations','apply','DB','--remote'],false,{CI:'true'});
  db.migrations_dir='migrations';
  writePagesConfig();
  deployCloudflare(true);
  function execute(sql){
    try {
      const data=JSON.parse(wr(['d1','execute','DB','--remote','--command',sql,'--json'],true,
        {CI:'true',WRANGLER_LOG:'log',WRANGLER_WRITE_LOGS:'false',WRANGLER_LOG_PATH:join(tmp,'d1-logs')}));
      if(data.length===1&&data[0].success!==false&&Array.isArray(data[0].results))return data[0].results;
    }catch{ /* Captured Wrangler errors can contain private manuscript data. */ }
    throw Error('Could not read or update structure metadata in D1. Check D1 access and rerun --structure-badges.');
  }
  await backfillStructure({execute,python,folder:tmp});
  console.log('Structure scan complete. No edition or draft revision numbers changed.');
}

// Explicit maintenance command. Neither the checked files nor the backups
// belong in a website snapshot. Ordinary uploads never enter this path.
function maintenanceDB(name){
  const call=(args,stage)=>{
    try {
      return parseD1Receipt(wr(['d1','execute','DB','--remote',...args,'--json'],true,
        {CI:'true',WRANGLER_LOG:'log',WRANGLER_WRITE_LOGS:'false',WRANGLER_LOG_PATH:join(tmp,'d1-logs')}));
    } catch(error) { throw d1Failure(error,stage); }
  };
  const select=(sql,stage='reading '+name+' records')=>call(['--command',sql],stage);
  const apply=(sql,stage='importing the '+name+' SQL file')=>{
    const file=join(tmp,name+'.sql');
    writeFileSync(file,sql,{mode:0o600});
    call(['--file',file,'--yes'],stage);
  };
  return {select,apply};
}
async function standardSpecialisations(){
  const {installStandards,readBundle}=await import('./standard-deploy.mjs');
  const folder=join(process.cwd(),'..','ADA_Standard_Update');
  const books=readBundle(join(folder,'ready'));
  mkdirSync(pages,{recursive:true});
  writePagesConfig();
  configureCloudflare();
  await installStandards({books,...maintenanceDB('standard'),folder,tmp});
}

async function cardinalsS2(){
  const folder=join(process.cwd(),'..','ADA_Theory_Revision');
  const {checkCardinalsS2,installCardinalsS2}=await import('./revision-deploy.mjs');
  const plans=await checkCardinalsS2(folder,tmp);
  if(mode==='--check-cardinals-s2'){
    console.log('Checked Cardinals S2 locally. No remote access or changes.');
    return;
  }
  mkdirSync(pages,{recursive:true});
  writePagesConfig();
  configureCloudflare();
  await installCardinalsS2({plans,folder,...maintenanceDB('cardinals-s2')});
}

async function reviseTheories(){
  const folder=join(process.cwd(),'..','ADA_Theory_Revision');
  // Keep the submitted manuscripts outside both the website and Git.
  // Run every validation against the same snapshot as the upcoming site.
  snapshot();
  const {checkRevision,installRevision}=await import(join(release,'tools/revision-deploy.mjs'));
  const plans=await checkRevision(folder,tmp);
  if(mode==='--check-revision'){
    console.log('Local release files, editions and Python archives checked. No remote access or changes.');
    return;
  }
  buildPages();
  configureCloudflare();
  await installRevision({plans,folder,...maintenanceDB('revision'),
    publishSite:()=>deployCloudflare(true)});
  try { pushGitHub(); }
  catch(error){
    console.error('The website and editions were published. GitHub sync is incomplete. Run bash deploy.sh --github-only.');
    throw error;
  }
}

async function rhProgramme(){
  if(mode==='--check-rh'){
    const {prepareRH}=await import('./rh-deploy.mjs');
    return prepareRH(tmp);
  }
  // Never fall back to verification during publication. The upload module
  // reads prepared editions and has no dependency on the proof checker.
  const publisher=await import('./rh-upload.mjs');
  mkdirSync(pages,{recursive:true});
  configureCloudflare();
  const db=maintenanceDB('rh');
  if(rhVolumes.has(mode))return publisher.uploadRHBackwards(db,rhVolumes.get(mode));
  return publisher.uploadRH(db);
}

async function categoryTheory(){
  const {categorySource,installCategory}=await import('./category-deploy.mjs');
  const source=await categorySource(tmp);
  if(mode==='--check-category'){
    const {checkCategory}=await import('../tests/category-rehearsal.mjs');
    return checkCategory(source,tmp);
  }
  mkdirSync(pages,{recursive:true});
  writePagesConfig();
  configureCloudflare();
  await installCategory({source,tmp,...maintenanceDB('category')});
}

async function algebra(){
  const {algebraSources}=await import('./algebra-source.mjs');
  const {installCategory}=await import('./category-deploy.mjs');
  const sources=await algebraSources(tmp);
  if(mode==='--check-algebra'){
    const {checkAlgebra}=await import('../tests/algebra-rehearsal.mjs');
    return checkAlgebra(sources,tmp);
  }
  mkdirSync(pages,{recursive:true});
  writePagesConfig();
  configureCloudflare();
  await installCategory({sources,tmp,...maintenanceDB('algebra')});
}

async function pointedVarieties(){
  const {pointedSources,pointedMapComplete}=await import('./pointed-source.mjs');
  const {installCategory}=await import('./category-deploy.mjs');
  const sources=await pointedSources(tmp);
  if(mode==='--check-pointed'){
    const {checkPointed}=await import('../tests/pointed-rehearsal.mjs');
    return checkPointed(sources,tmp);
  }
  mkdirSync(pages,{recursive:true});
  writePagesConfig();
  configureCloudflare();
  await installCategory({sources,tmp,...maintenanceDB('pointed'),retryMode:mode});
  console.log('All four editions verified in D1.');
  const site='https://ada-library.pages.dev';
  try{
    const result=await fetch(site+'/api/publications?map=1',{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(result.ok&&pointedMapComplete(await result.json(),sources))
      console.log('The public theory map shows all four editions in dependency order.');
    else console.warn('The public theory map has not confirmed all four editions. Refresh the map to check.');
  }catch{
    console.warn('Could not reach the public theory map to verify visibility. The editions are saved.');
  }
  console.log('Theory map · '+site+'/map?focus='+encodeURIComponent(sources.at(-1).id));
}

async function principles(){
  const {principlesSource}=await import('./principles-source.mjs');
  const {installCategory}=await import('./category-deploy.mjs');
  const source=await principlesSource(tmp,mode.endsWith('-logical-principles'));
  if(mode==='--check-principles'||mode==='--check-logical-principles'){
    const {checkPrinciples}=await import('../tests/principles-rehearsal.mjs');
    return checkPrinciples(source,tmp);
  }
  mkdirSync(pages,{recursive:true});
  writePagesConfig();
  configureCloudflare();
  await installCategory({source,tmp,...maintenanceDB('principles'),retryMode:mode});
}

async function sets(){
  const {setsSource}=await import('./sets-source.mjs');
  const {installCategory}=await import('./category-deploy.mjs');
  const source=await setsSource(tmp);
  if(mode==='--check-sets'){
    const {checkSets}=await import('../tests/sets-rehearsal.mjs');
    return checkSets(source,tmp);
  }
  mkdirSync(pages,{recursive:true});
  writePagesConfig();
  configureCloudflare();
  await installCategory({source,tmp,...maintenanceDB('sets'),retryMode:mode});
}

async function main() {
  if(mode==='--check-sets'||mode==='--publish-sets')return sets();
  if(['--check-principles','--publish-principles','--check-logical-principles','--publish-logical-principles'].includes(mode))return principles();
  if(mode==='--check-pointed'||mode==='--publish-pointed')return pointedVarieties();
  if(mode==='--check-algebra'||mode==='--publish-algebra')return algebra();
  if(mode==='--check-category'||mode==='--publish-category')return categoryTheory();
  if(rhUpload||mode==='--check-rh')return rhProgramme();
  if(['--check-cardinals-s2','--cardinals-s2'].includes(mode))return cardinalsS2();
  if(['--check-revision','--revise-theories'].includes(mode))return reviseTheories();
  if (mode === '--standard-specialisations') return standardSpecialisations();
  if (mode === '--migrate') return migrate();
  if (mode === '' || mode === '--cloudflare-only') refreshEditor();
  snapshot();
  if (mode !== '--github-only') buildPages();
  if (mode === '--structure-badges') return deployStructureBadges();
  if (mode === '--pages-zip') {
    pagesZip(process.argv[3]);
  } else if (mode === '--check') {
    console.log('Release snapshot and Worker compiled. No remote changes.');
  } else {
    if (mode !== '--github-only') deployCloudflare();
    if (mode !== '--cloudflare-only') {
      try { pushGitHub(); }
      catch (error) {
        console.error('GitHub sync incomplete. Check GitHub write access, then run bash deploy.sh --github-only.');
        throw error;
      }
    }
  }
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
