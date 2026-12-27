import {createHash} from 'node:crypto';
import {readWorkspaceSource} from './workspace-source.mjs';

// The Pages project can be visible even when the same Wrangler login cannot
// read D1. Check before preparing SQL or uploading a deployment.
const scopes = ['account:read', 'user:read', 'pages:write', 'd1:write'];

export function checkAccess({whoami, login, interactive}) {
  let user;
  try {
    user = whoami();
  } catch (error) {
    if (!/loggedIn"\s*:\s*false|not authenticated|not logged in/i.test(error.message)) throw error;
  }
  // Wrangler only reports OAuth scopes for its own browser session. API
  // tokens and CI credentials are checked by Cloudflare's resource lookups.
  if (user?.loggedIn && user.authType !== 'OAuth Token') return;
  const missing = scopes.filter(scope => !user?.tokenPermissions?.includes(scope));
  if (user?.loggedIn && !missing.length) return;
  const reason = user?.loggedIn ? 'Wrangler is missing ' + missing.join(', ') + '.' : 'Wrangler needs a Cloudflare login.';
  if (!interactive) throw Error(reason + ' Run the deploy command in Terminal or provide a token with Pages and D1 edit access.');
  console.log(reason + ' Approve Pages and D1 access in the Cloudflare window to continue.');
  login(['login', '--scopes', ...scopes]);
  const renewed = whoami();
  if (!renewed?.loggedIn || renewed.authType !== 'OAuth Token' ||
      !scopes.every(scope => renewed.tokenPermissions?.includes(scope)))
    throw Error('Cloudflare did not confirm the requested Pages and D1 access. Deployment stopped before any remote changes.');
}

// Read immutable public records via the authenticated DB binding. The query
// computes edition families without returning a private draft identifier.
export function publicationHistory(select) {
  const rows = select(`SELECT id,title AS moduleTitle,
    COALESCE((SELECT json_extract(cover,'$.title') FROM publication_covers WHERE publication_id=publications.id),title) AS title,
    'v'||edition AS version, published_at AS publishedAt,
    first_value(id) OVER (PARTITION BY COALESCE(series_id,draft_id) ORDER BY edition DESC) AS latestId,
    ancestors, json_remove(proof_stats,'$.sourceHash','$.stamps') AS proof_stats
    FROM publications ORDER BY published_at DESC, id`);
  // Check the repaired series even when the public site blocks automated reads.
  const first = rows.find(p => p.id === '45596dfb-ce56-4929-b13f-dad1c3649c15');
  const second = rows.find(p => p.id === 'e3354fb1-f694-4f13-b398-bb5134264c3e');
  if (first && second && (first.version !== 'v1' || second.version !== 'v2' ||
      first.latestId !== second.latestId))
    throw Error('Ordinals v1 and v2 must share one publication history.');
  return rows.map(({ancestors, proof_stats, ...row}) => ({
    ...row, ancestors: JSON.parse(ancestors), proofStats: proof_stats ? JSON.parse(proof_stats) : null
  }));
}

export function publicationSource(select, entry) {
  if (typeof entry.id !== 'string' || !/^[a-z0-9_-]{1,64}$/.test(entry.id))
    throw Error('Invalid public edition ID.');
  const rows = select(`SELECT id, published_at AS publishedAt, ancestors, raw
    FROM publications WHERE id='${entry.id}' LIMIT 1`);
  if (rows.length !== 1 || rows[0].id !== entry.id || rows[0].publishedAt !== entry.publishedAt)
    throw Error('Could not match this edition to the published snapshot.');
  return {...rows[0], raw: readWorkspaceSource(select,rows[0].raw), ancestors: JSON.parse(rows[0].ancestors)};
}

// Trust only chunks committed by the independent checker. A publisher's
// report, including one for a theory with no proofs, is never sufficient.
function certifiedChunks(build) {
  if (!/^[0-9a-f]{64}$/.test(build)) throw Error('Invalid checker version.');
  return `FROM publication_contexts c JOIN publications p ON p.id=c.publication_id
    WHERE c.checker_version='${build}' AND c.ancestors=p.ancestors
      AND json_extract(p.proof_stats,'$.provenance')='library'
      AND json_type(p.proof_stats,'$.complete')='true'
      AND json_extract(p.proof_stats,'$.version')=c.checker_version
      AND json_type(p.proof_stats,'$.theorems')='integer'
      AND json_type(p.proof_stats,'$.confirmed')='integer'
      AND json_extract(p.proof_stats,'$.theorems')=json_extract(p.proof_stats,'$.confirmed')
      AND json_type(p.proof_stats,'$.stamps')='array'
      AND json_array_length(p.proof_stats,'$.stamps')=json_extract(p.proof_stats,'$.confirmed')
      AND json_extract(p.proof_stats,'$.sourceHash')=c.source_hash
      AND json_extract(p.proof_stats,'$.planHash')=c.plan_hash
      AND json_extract(p.proof_stats,'$.contextHash')=c.payload_hash`;
}

export function currentContexts(select, build) {
  const rows = select(`SELECT c.publication_id AS id ${certifiedChunks(build)}
    GROUP BY c.publication_id HAVING min(c.part)=0 AND max(c.part)+1=count(*)
      AND min(c.parts)=count(*) AND max(c.parts)=count(*)`);
  return new Set(rows.map(row=>row.id));
}

export function pendingEditions(history, build, ready, archives = new Set()) {
  // Process parents before children so the same run can use new contexts.
  // A partial check is a valid historical report, never a reusable context.
  return history.filter(({builtin,id,proofStats:stats}) => {
    if (builtin) return false;
    if (stats?.version !== build || stats.provenance !== 'library') return true;
    if (stats.complete === false || ready.has(id)) return false;
    // A successful check may produce a report and a certified ZIP but no
    // import snapshot. Leave that ID out of ready so children check source.
    // If a promised snapshot is missing or broken, continue to repair it.
    const noSnapshot = !Object.hasOwn(stats,'contextHash') && !Object.hasOwn(stats,'planHash') &&
      !Object.hasOwn(stats,'pythonImports');
    return !(noSnapshot && archives.has(id) && stats.complete === true &&
      Number.isSafeInteger(stats.theorems) && stats.theorems >= 0 && stats.confirmed === stats.theorems);
  })
    .sort((a,b) => a.ancestors.length - b.ancestors.length ||
      Number(b.latestId === b.id) - Number(a.latestId === a.id));
}

const digest = text => createHash('sha256').update(text).digest('hex');

// Refresh only a previously intact build. A missing binding, duplicate script
// or altered payload still requires a full editor rebuild.
export function staleSearchModules(editor, source) {
  const stale = [];
  for (const [file, tag] of [['ada_search.py', 'search-source'], ['ada_anna.py', 'anna-source'],
      ['ada_cole.py', 'cole-source'], ['ada_lisa.py', 'lisa-source'],
      ['ada_jake.py', 'jake-source'], ['ada_iris.py', 'iris-source'], ['ada_tess.py', 'tess-source'],
      ['ada_saturation.py', 'saturation-source'],
      ['ada_milo.py', 'milo-source'], ['ada_milo_catalogue.py', 'milo-catalogue'],
      ['ada_identities.py', 'identities-source'], ['ada_discovery.py', 'discovery-source'],
      ['ada_cooperate.py', 'cooperate-source']]) {
    const prefix = `<script id="${tag}" type="text/plain" data-version="`;
    const start = editor.indexOf(prefix);
    const body = start + prefix.length + 64 + 2; // SHA-256 followed by ">
    const end = editor.indexOf('</script>', body);
    const embedded = editor.slice(body, end);
    if (start < 0 || editor.indexOf(prefix, start + 1) !== -1 || end < body ||
        !editor.startsWith(prefix + digest(embedded) + '">', start) ||
        !editor.includes(`'${file}':$('#${tag}').textContent`))
      throw Error(`Invalid embedded ${file}. Rebuild with python3 -B tools/build_editor.py.`);
    if (embedded !== source(file).replace(/\r\n/g, '\n')) stale.push(file);
  }
  return stale;
}

export function certifiedPrefix(select, ancestors, history, ready, build) {
  for (let n=ancestors.length-1; n>=0; n--) {
    const entry = history.get(ancestors[n]);
    if (!entry || !ready.has(entry.id) || entry.ancestors.length !== n ||
        !entry.ancestors.every((id,i)=>id===ancestors[i])) continue;
    const source = publicationSource(select, entry);
    if (JSON.stringify(source.ancestors) !== JSON.stringify(entry.ancestors)) continue;
    const chunks = select(`SELECT c.part, c.parts, c.plan_hash, c.payload_hash, c.gzip
      ${certifiedChunks(build)} AND c.publication_id='${entry.id}' AND c.source_hash='${digest(source.raw)}'
      ORDER BY c.part`);
    if (!chunks.length || chunks.some((row,i)=>row.part!==i || row.parts!==chunks.length)) continue;
    const {plan_hash:planHash, payload_hash:contextHash} = chunks[0];
    const gzip = chunks.map(row=>row.gzip).join('');
    if (!/^[0-9a-f]{64}$/.test(planHash) || !gzip.startsWith('H4sI') || digest(gzip)!==contextHash) continue;
    return {id:entry.id, ancestors:entry.ancestors, version:build, provenance:'library', planHash, gzip};
  }
  return null;
}

export function selectPublished(wr, sql) {
  const raw = wr(['d1','execute','DB','--remote','--command',sql,'--json'], true,
    {WRANGLER_WRITE_LOGS:'false', WRANGLER_LOG:'log'});
  let response;
  try { response = JSON.parse(raw); }
  catch { throw Error('Wrangler did not return a JSON publication result.'); }
  if (!Array.isArray(response) || response.length !== 1 ||
      response[0]?.success !== true || !Array.isArray(response[0]?.results))
    throw Error('D1 did not confirm the publication read.');
  return response[0].results;
}

// Check against all historical entries, including old editions that are
// still valid targets of stored imports. Never infer identity from a title.
export function checkCatalogue(catalogue, map, history, publicHistory) {
  const all = history.publications.filter(p => !p.builtin);
  if (publicHistory) {
    const live = publicHistory.publications.filter(p => !p.builtin);
    const byId = new Map(live.map(p => [p.id, p]));
    if (live.length !== all.length || all.some(p => byId.get(p.id)?.version !== p.version ||
        byId.get(p.id)?.latestId !== p.latestId))
      throw Error('The public version history does not match the published editions.');
  }
  const current = new Map(all.filter(p => p.id === p.latestId).map(p => [p.id, p]));
  const visible = catalogue.publications.filter(p => !p.builtin);
  const ids = catalogue.publications.map(p => p.id);
  if (!map.aliases || visible.length !== current.size || new Set(ids).size !== ids.length ||
      visible.some(p => p.id !== p.latestId || current.get(p.id)?.version !== p.version) ||
      JSON.stringify(map.publications.map(p => p.id)) !== JSON.stringify(ids))
    throw Error('The catalogue and theory map do not match the current editions.');
  for (const p of all) {
    const latest = current.get(p.latestId);
    if (!latest || (p.id !== p.latestId &&
        (map.aliases[p.id] !== latest.id || !(Number(p.version.slice(1)) < Number(latest.version.slice(1))))))
      throw Error('An earlier edition is missing its link to the latest publication.');
  }
  return visible;
}
