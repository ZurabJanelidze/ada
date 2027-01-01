import {encodeSource, readSource, writeSource} from './workspace-source.mjs';
import {validConfirmations, readConfirmations, writeConfirmations} from './draft-confirmations.mjs';
import {ADAExtend} from './extend.mjs';
import {pythonArchive, archiveStatements, matchingArchive, storedPython} from './python.mjs';
import {importedPython} from './python-imports.mjs';
import {packStructure, readStructure, specialisationFlags} from './structure.mjs';
import standardEditions from './standard-editions.json' with {type:'json'};
import {messages} from './messages.mjs';
import {libraries} from './libraries.mjs';
import {miloModel} from './milo-model.mjs';
import {countFormulators, replayParent} from './replay.mjs';
import { checkerVersion, currentChecker, reportKernel, supportedKernels } from './checker-versions.mjs';
import { draftProofCommands, manuscriptDeclarations, structureShape } from './declarations.mjs';
import { entirelyGenerated, generatedField, generatedProofStamps, matchingDraftProofStamps,
  checkedEdition, completedProofReport, earlierProofs, currentOrigins, completeOriginReport, proofStrategies, portableOrigins } from './proof-origins.mjs';
import {editionChanges} from './edition-changes.mjs';
import editions from './builtins.json' with { type: 'json' };
import googleConfig from './google-client.json' with { type: 'json' };

const utf8 = new TextEncoder();
const defaultSourceBytes = 1_800_000;
const maxBody = 4_000_000;
const sessionLifetime = 60 * 60 * 24 * 14;
// An editor left open across a deployment can compare its pinned checker
// with the version that will validate this revision before loading scripts.
const checkerVersions = Object.fromEntries(supportedKernels.map(kernel => [kernel, checkerVersion(kernel)]));
const timestamp = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
const secret = size => hex(crypto.getRandomValues(new Uint8Array(size)));
const digest = async text => hex(await crypto.subtle.digest('SHA-256', utf8.encode(text)));
// Include opt-in grammar settings that affect the reading of the body.
// Preserve every legacy fingerprint and ignore purely visual settings.
const groupedHeader = '// @displays v1 {"groupedConjunction":true}\n';
const manuscriptHash = (body, displays) => {
  if (displays?.groupedConjunction === true) body = groupedHeader + body;
  if (displays?.writer === 'leo' && Array.isArray(displays.commandProofs) && displays.commandProofs.length)
    body = '// @commandProofs ' + JSON.stringify(displays.commandProofs) + '\n' + body;
  return digest(body);
};

class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function requireValue(test, message, status = 400) {
  if (!test) throw new Problem(status, message);
}
function json(data, status = 200, extra = {}) {
  return Response.json(data, { status, headers: {
    'Cache-Control': 'private, no-store',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    ...extra
  } });
}

async function readLimited(stream, limit) {
  requireValue(stream, 'Request body required.');
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let length = 0;
  const chunks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      throw new Problem(413, 'The document is too large.');
    }
    chunks.push(decoder.decode(value, { stream: true }));
  }
  return chunks.join('') + decoder.decode();
}
async function input(request, limit = maxBody) {
  try {
    const data = JSON.parse(await readLimited(request.body, limit));
    requireValue(data && typeof data === 'object' && !Array.isArray(data), 'Expected a JSON object.');
    return data;
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem(400, 'Invalid JSON request.');
  }
}

// Fixed windows use one atomic upsert, including when multiple requests arrive together.
async function rate(db, operation, key, limit, seconds = 600) {
  const now = Math.floor(Date.now() / 1000);
  const bucket = await digest(operation + ':' + key);
  const hit = await db.prepare(`
    INSERT INTO throttle (bucket, count, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(bucket) DO UPDATE SET
      count = CASE WHEN expires_at <= ? THEN 1 ELSE count + 1 END,
      expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END
    RETURNING count`).bind(bucket, now + seconds, now, now).first();
  requireValue(hit.count <= limit, 'Too many attempts. Please try again later.', 429);
}
function cookieName(url) {
  return url.protocol === 'https:' ? '__Host-ada' : 'ada-local';
}
function cookie(url, token, lifetime, suffix = '') {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return cookieName(url) + suffix + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + lifetime + secure;
}
function readCookie(request, url, suffix = '') {
  const name = cookieName(url) + suffix + '=';
  const token = request.headers.get('cookie')?.split(';').map(x => x.trim())
    .find(x => x.startsWith(name))?.slice(name.length);
  return token && /^[0-9a-f]{64}$/.test(token) ? token : null;
}
async function sessionKey(request, url) {
  const token = readCookie(request, url);
  return token ? digest(token) : null;
}
// The account ID is pinned in D1. No submitted username, cover or request
// option can grant the exception. Keep the usual session shape for everyone else.
function sessionUser(row) {
  if (!row) return null;
  const {id,username,unlimited} = row;
  return {id, username, ...(unlimited ? {maxSourceBytes:null} : {})};
}
const workspaceAccount = `SELECT accounts.id, username,
  EXISTS(SELECT 1 FROM workspace_unlimited w WHERE w.owner=accounts.id) AS unlimited`;
const workspaceBody = (user,limit=maxBody) => user.maxSourceBytes===null ? Infinity : limit;
const fitsWorkspace = (user,raw) => user.maxSourceBytes===null || utf8.encode(raw).length<=defaultSourceBytes;
async function signedIn(request, url, db) {
  const key = await sessionKey(request, url);
  if (!key) return null;
  return sessionUser(await db.prepare(`${workspaceAccount} FROM sessions
    JOIN accounts ON sessions.owner=accounts.id WHERE digest=? AND expires_at > ?`)
    .bind(key, Math.floor(Date.now() / 1000)).first());
}
async function passwordKey(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: utf8.encode(salt), iterations
  }, key, 256);
  return hex(bits);
}
function sameKey(left, right) {
  if (crypto.subtle.timingSafeEqual) {
    return crypto.subtle.timingSafeEqual(utf8.encode(left), utf8.encode(right));
  }
  // Node's Web Crypto has no timingSafeEqual. Both values have fixed length.
  let mismatch = 0;
  for (let i = 0; i < 64; i++) mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return mismatch === 0;
}
function publicName(value) {
  const username = typeof value === 'string' ? value.trim().toLowerCase() : '';
  requireValue(/^[a-z][a-z0-9_-]{2,31}$/.test(username),
    'Use 3–32 characters, starting with a letter. Letters, digits, _ and - are allowed.');
  return username;
}
async function authenticate(request, url, db, register) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  await rate(db, 'auth', ip, 30);
  const data = await input(request, 16_384);
  const username = publicName(data.username);
  requireValue(typeof data.password === 'string' && data.password.length >= 12 &&
    data.password.length <= 256, 'Use a password of 12–256 characters.');
  await rate(db, 'user-auth', username, 12);
  const rounds = 100_000;
  let user;
  if (register) {
    const salt = secret(16);
    const verifier = await passwordKey(data.password, salt, rounds);
    user = await db.prepare(`INSERT INTO accounts (id, username, salt, verifier, iterations, created_at)
      VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(username) DO NOTHING RETURNING id, username`)
      .bind(uid(), username, salt, verifier, rounds, timestamp()).first();
    requireValue(user, 'This username is taken. Choose another or sign in.', 409);
  } else {
    const account = await db.prepare('SELECT * FROM accounts WHERE username=?').bind(username).first();
    // Take the same derivation path even for a missing account.
    const verifier = await passwordKey(data.password, account?.salt ?? secret(16), account?.iterations ?? rounds);
    const allowsPassword = account && /^[0-9a-f]{64}$/.test(account.verifier);
    requireValue(sameKey(verifier, allowsPassword ? account.verifier : '0'.repeat(64)) && allowsPassword,
      'Incorrect username or password.', 401);
    user = { id: account.id, username: account.username };
  }
  return startSession(request, url, db, user, register);
}
async function startSession(request, url, db, user, register) {
  const now = Math.floor(Date.now() / 1000);
  const prior = await sessionKey(request, url);
  const token = secret(32);
  const results = await db.batch([
    db.prepare('DELETE FROM throttle WHERE expires_at <= ?').bind(now),
    db.prepare('DELETE FROM sessions WHERE expires_at <= ? OR digest=?').bind(now, prior ?? ''),
    db.prepare('INSERT INTO sessions (digest, owner, expires_at) VALUES (?, ?, ?)')
      .bind(await digest(token), user.id, now + sessionLifetime),
    db.prepare(`${workspaceAccount} FROM accounts WHERE accounts.id=?`).bind(user.id)
  ]);
  return json({user:sessionUser(results.at(-1).results[0])}, register ? 201 : 200, { 'Set-Cookie': cookie(url, token, sessionLifetime) });
}

// Google Identity Services returns a credential to our own same-origin form.
// Each tab gets its own challenge, bound to a short-lived HttpOnly browser cookie.
// Reuse the expiry-indexed throttle table for one-use, hashed challenge records.
const googleJWKS = 'https://www.googleapis.com/oauth2/v3/certs';
const googleRetry = 'Google sign-in expired or could not be verified. Please sign in again.';
const googleUnavailable = 'Google sign-in is temporarily unavailable. Please try again later.';
const googleCookie = '-google';
const googleTTL = 600;
const seconds = () => Math.floor(Date.now() / 1000);
function googleClient(env) {
  const id = env.GOOGLE_CLIENT_ID ?? googleConfig.clientId;
  return typeof id === 'string' && /^[a-z0-9_-]{1,240}\.apps\.googleusercontent\.com$/i.test(id) ? id : null;
}
const challengeKey = (origin, clientId, browser, nonce) =>
  digest(['google-challenge', origin, clientId, browser, nonce].join(':'));
async function googleChallenge(request, url, env) {
  const clientId = googleClient(env);
  if (!clientId) return json({ clientId: null });
  const origin = request.headers.get('Origin'), site = request.headers.get('Sec-Fetch-Site');
  requireValue((!origin || origin === url.origin) && (!site || site === 'same-origin' || site === 'none'),
    'Request Google sign-in from the ADA site.', 403);
  const db = env.DB;
  await rate(db, 'google-start', request.headers.get('CF-Connecting-IP') || 'local', 90);
  // Only offer the button after this Worker can load Google's verification keys.
  // The POST verifies the credential independently, even on another instance.
  await googleSigningKeys();
  const browser = readCookie(request, url, googleCookie) || secret(32);
  const nonce = secret(32);
  const key = await challengeKey(url.origin, clientId, browser, nonce);
  const now = seconds();
  await db.batch([
    db.prepare('DELETE FROM throttle WHERE expires_at <= ?').bind(now),
    db.prepare('INSERT INTO throttle (bucket, count, expires_at) VALUES (?, 0, ?)').bind(key, now + googleTTL)
  ]);
  return json({ clientId, nonce }, 200, { 'Set-Cookie': cookie(url, browser, googleTTL, googleCookie) });
}

// The only remote trust anchor is Google's fixed HTTPS JWKS endpoint. Never
// follow a URL, certificate chain or embedded signing key supplied by a token.
let googleKeys;
async function googleSigningKeys(kid) {
  const now = seconds();
  const previous = googleKeys;
  if (previous?.until > now && (kid === undefined || previous.keys.has(kid) || now - previous.fetched < 60)) {
    return previous.keys;
  }
  try {
    // Workers at this compatibility date only accept "manual" or "follow".
    // Reject redirects ourselves, without ever contacting their destination.
    const response = await fetch(googleJWKS, {
      redirect: 'manual', signal: AbortSignal.timeout(7000), headers: { Accept: 'application/json' }
    });
    if (response.status !== 200) throw Error();
    const document = JSON.parse(await readLimited(response.body, 131_072));
    const keys = new Map();
    for (const key of document.keys) {
      if (key.kty !== 'RSA' || key.alg !== 'RS256' || key.use !== 'sig' || !key.kid) continue;
      const imported = await crypto.subtle.importKey('jwk', {
        kty: 'RSA', n: key.n, e: key.e, alg: 'RS256'
      }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
      keys.set(key.kid, imported);
    }
    if (!keys.size) throw Error();
    const cache = response.headers.get('Cache-Control') || '';
    const maxAge = Number(cache.match(/\bmax-age=(\d+)/i)?.[1] || 0);
    const age = Math.max(0, Number(response.headers.get('Age') || 0));
    const ttl = /\bno-(?:cache|store)\b/i.test(cache) ? 0 : Math.min(86_400, Math.max(0, maxAge - age));
    googleKeys = { keys, fetched: now, until: now + ttl };
    return keys;
  } catch {
    throw new Problem(503, googleUnavailable);
  }
}
function jwtBytes(segment) {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) throw Error();
  const text = segment.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(text + '='.repeat((4 - text.length % 4) % 4));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function googleIdentity(credential, clientId) {
  try {
    if (typeof credential !== 'string' || credential.length > 12_288) throw Error();
    const parts = credential.split('.');
    if (parts.length !== 3) throw Error();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const header = JSON.parse(decoder.decode(jwtBytes(parts[0])));
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(header.kid) || header.crit !== undefined) throw Error();
    const key = (await googleSigningKeys(header.kid)).get(header.kid);
    if (!key || !await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, jwtBytes(parts[2]),
      utf8.encode(parts[0] + '.' + parts[1]))) throw Error();
    const token = JSON.parse(decoder.decode(jwtBytes(parts[1])));
    const now = seconds();
    if (!['https://accounts.google.com', 'accounts.google.com'].includes(token.iss) ||
      token.aud !== clientId || (token.azp !== undefined && token.azp !== clientId) ||
      !Number.isSafeInteger(token.exp) || token.exp <= now ||
      !Number.isSafeInteger(token.iat) || token.iat > now + 60 || token.iat >= token.exp ||
      (token.nbf !== undefined && (!Number.isSafeInteger(token.nbf) || token.nbf > now)) ||
      typeof token.sub !== 'string' || !/^[!-~]{1,255}$/.test(token.sub) ||
      typeof token.nonce !== 'string' || !/^[a-f0-9]{64}$/.test(token.nonce)) throw Error();
    return { subject: await digest('https://accounts.google.com:' + token.sub), nonce: token.nonce };
  } catch (error) {
    if (error instanceof Problem && error.status === 503) throw error;
    throw new Problem(401, googleRetry);
  }
}

async function googleSignIn(request, url, env) {
  const db = env.DB, clientId = googleClient(env);
  requireValue(clientId, googleUnavailable, 503);
  await rate(db, 'auth', request.headers.get('CF-Connecting-IP') || 'local', 30);
  const browser = readCookie(request, url, googleCookie);
  requireValue(browser, googleRetry, 401);
  const data = await input(request, 16_384);
  const { subject, nonce } = await googleIdentity(data.credential, clientId);
  const key = await challengeKey(url.origin, clientId, browser, nonce);
  const lookup = 'SELECT a.id, a.username FROM accounts a JOIN google_accounts g ON a.id=g.owner WHERE g.subject_hash=?';
  const live = 'SELECT 1 FROM throttle WHERE bucket=? AND count=0 AND expires_at>?';
  requireValue(await db.prepare(live).bind(key, seconds()).first(), googleRetry, 401);
  const existing = await db.prepare(lookup).bind(subject).first();
  if (!existing && data.username === undefined) return json({ needsUsername: true });

  const changes = [];
  if (!existing) {
    const username = publicName(data.username);
    const id = uid();
    // A marker outside the verifier's hexadecimal alphabet disables password
    // login. A username collision never links another user's private drafts.
    changes.push(
      db.prepare(`INSERT INTO accounts (id, username, salt, verifier, iterations, created_at)
        SELECT ?, ?, ?, '!google', 100000, ?
        WHERE EXISTS (${live}) AND NOT EXISTS (SELECT 1 FROM google_accounts WHERE subject_hash=?)
        ON CONFLICT(username) DO NOTHING`).bind(id, username, secret(16), timestamp(), key, seconds(), subject),
      db.prepare('INSERT INTO google_accounts (subject_hash, owner) SELECT ?, id FROM accounts WHERE id=?')
        .bind(subject, id)
    );
  }
  // D1 batches execute transactionally. A taken name leaves the challenge
  // usable for a retry. Successful sign-in consumes it once, even under races.
  const results = await db.batch([...changes, db.prepare(lookup).bind(subject),
    db.prepare(`DELETE FROM throttle WHERE bucket=? AND count=0 AND expires_at>?
      AND EXISTS (SELECT 1 FROM google_accounts WHERE subject_hash=?) RETURNING bucket`)
      .bind(key, seconds(), subject)
  ]);
  const user = results.at(-2).results[0];
  requireValue(user, 'This username is taken. Choose a different public username.', 409);
  requireValue(results.at(-1).results.length === 1, googleRetry, 401);
  return startSession(request, url, db, user, !existing);
}

const draftFields = 'id, title, revision, updated_at AS updatedAt';
// Structural metadata is advisory and bound to one exact saved revision.
// It cannot change a proof verdict or make a theory publishable.
function draftStructure(raw,report) {
  if (!report) return null;
  try {
    const headers=fileHeaders(raw);
    const body=raw.slice(headers.offset).replace(/\r\n?/g,'\n');
    const packed=packStructure(report,body.split('\n').length);
    if(!packed)return null;
    const shape=structureShape(body,headers.displays&&parseHeader(headers.displays));
    const positive=report.structure==='S'||report.structure==='U'||report.standard===true||report.freeSlots===true;
    if(positive && (!shape.content||shape.incomplete))return null;
    if(shape.lines.length!==report.structureLines.length)return null;
    for(const [index,line] of shape.lines.entries()){
      const entry=report.structureLines[index];
      if(!line){if(entry!==null)return null;continue}
      if(!entry || !!line.steps!==!!entry.steps)return null;
      if(line.steps){
        if(line.steps.length!==entry.steps.length ||
           line.steps.some((step,k)=>step==null ? entry.steps[k]!=null :
             entry.steps[k]==null || step[0]<0 && entry.steps[k]!=='?'))return null;
      }else if(line.at<0 && entry.value!=='?')return null;
    }
    return packed;
  } catch { return null; }
}
async function finishStructure(request,db,user,id) {
  await rate(db,'structure',user.id,120,60);
  const {revision,sourceHash,report}=await input(request,workspaceBody(user));
  const draft=await ownedDraft(db,user,id);
  requireValue(revision===draft.revision && sourceHash===await digest(draft.raw),conflict,409);
  const packed=draftStructure(draft.raw,report);
  requireValue(packed,'Invalid structure report.',422);
  // Allow a slow scan to finish after autosave or publication. Never
  // follow the draft to a later revision or a different edition.
  const [saved,published]=await db.batch([
    db.prepare('UPDATE drafts SET structure_lines=? WHERE id=? AND owner=? AND revision=? RETURNING id')
      .bind(packed,id,user.id,revision),
    db.prepare(`UPDATE publications SET structure_lines=? WHERE draft_id=? AND revision=?
      AND EXISTS (SELECT 1 FROM drafts d WHERE d.id=? AND d.owner=? AND d.revision=?
        AND d.raw=publications.raw) RETURNING id`).bind(packed,id,revision,id,user.id,revision)
  ]);
  requireValue(saved.results.length,conflict,409);
  return json({structure:packed[0],...specialisationFlags(packed.slice(-32)),published:!!published.results.length});
}
const conflict = 'This draft has changed. Reopen it or save your edits as a new draft.';
async function draftConfirmations(request,url,db,user,id) {
  const put=request.method==='PUT';
  if (put) await rate(db,'draft-confirmations',user.id,120,60);
  const draft=await ownedDraft(db,user,id);
  const data=put ? await input(request,24*1024*1024) : {
    revision:Number(url.searchParams.get('revision')),kernel:url.searchParams.get('kernel')
  };
  const {revision,kernel}=data,version=checkerVersion(kernel);
  requireValue(version && Number.isSafeInteger(revision) && revision>0,'Invalid checker or draft revision.');
  requireValue(revision===draft.revision,conflict,409);
  const sourceHash=await digest(draft.raw);
  const header={id,revision,sourceHash,kernel,version,format:1};
  if (put) {
    requireValue(data.sourceHash===sourceHash,conflict,409);
    requireValue(data.version===version,'The proof checker has changed.',409);
    requireValue(validConfirmations(data,await savedManuscript(draft.raw)),'Invalid proof confirmations.',422);
    requireValue(await writeConfirmations(db,user.id,header,data.entries,digest),conflict,409);
    return json({count:data.entries.length});
  }
  const entries=await readConfirmations(db,user.id,header,digest);
  requireValue(await db.prepare('SELECT 1 FROM drafts WHERE id=? AND owner=? AND revision=?')
    .bind(id,user.id,revision).first(),conflict,409);
  return json({...header,entries});
}
function optionalId(id) {
  requireValue(id == null || (typeof id === 'string' && /^[a-z0-9_-]{1,64}$/.test(id)),
    'Invalid draft or publication ID.');
  return id ?? null;
}
async function ownedDraft(db, user, id) {
  const draft = await db.prepare(`SELECT ${draftFields}, raw, structure_lines FROM drafts WHERE id=? AND owner=?`)
    .bind(id, user.id).first();
  requireValue(draft, 'Draft not found.', 404);
  draft.raw = await readSource(db,draft.raw);
  return readStructure(draft);
}
async function save(request, db, user, id, autosave) {
  // Rapid proof completions have a separate budget. Leave manual saves
  // available even during a long parallel search.
  if (autosave) {
    requireValue(id && request.method==='PUT', 'Proof autosave requires an existing draft.');
    await rate(db, 'proof-save', user.id, 120, 60);
  } else await rate(db, 'save', user.id, 120);
  const data = await input(request,workspaceBody(user));
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  requireValue(title && title.length <= 140 && !/[\x00-\x1f\x7f]/.test(title),
    'Give the draft a title of at most 140 characters.');
  requireValue(typeof data.raw === 'string' && data.raw.trim() && !/[\0\ud800-\udfff]/u.test(data.raw),
    'An ADA document is required.');
  requireValue(fitsWorkspace(user,data.raw),
    'Server drafts can contain up to 1,800,000 bytes. Save a local copy instead.', 413);
  const packed=draftStructure(data.raw,data.structureReport);
  if (id) requireValue(Number.isSafeInteger(data.revision) && data.revision >= 1, 'A draft revision is required.');
  const draftId = id || uid();
  const source = await encodeSource(data.raw);
  let statement;
  if (id) {
    // Match the revision in the write itself to avoid a read-then-save race.
    statement = db.prepare(`UPDATE drafts SET title=?, raw=?, updated_at=?, structure_lines=?, revision=revision+1
      WHERE id=? AND owner=? AND revision=? RETURNING ${draftFields}, raw, structure_lines`)
      .bind(title, source.stored, timestamp(), packed, id, user.id, data.revision);
  } else {
    // Remember an author's own starting edition even after a rename and reopen.
    // Opening another author's work never associates it with this account.
    statement = db.prepare(`INSERT INTO drafts (id, owner, title, raw, revision, updated_at, structure_lines, source_publication_id)
      VALUES (?, ?, ?, ?, 1, ?, ?, (SELECT p.id FROM publications p JOIN drafts d ON d.id=p.draft_id
        WHERE p.id=? AND d.owner=?)) RETURNING ${draftFields}, raw, structure_lines`)
      .bind(draftId, user.id, title, source.stored, timestamp(), packed, optionalId(data.sourcePublicationId), user.id);
  }
  const draft = await writeSource(db,statement,draftId,source);
  if (!draft) {
    await ownedDraft(db, user, id);
    throw new Problem(409, conflict);
  }
  // Return exactly this transaction's snapshot, including when a second
  // tab advances the draft before this response reaches the client.
  requireValue(draft.raw===source.stored, 'The stored draft differs from the submitted file.', 500);
  draft.raw=data.raw;
  // Saving remains private. Only attribution of identical, already public
  // proofs may be added. A draft edit can never revoke a public credit.
  let credited;
  // Publication has its own attribution pass against the checked revision.
  // Do not rebuild two proof plans before acknowledging its private save.
  if (!autosave && data.forPublication!==true && data.raw.includes('// @proofs v1 ') && (id || data.sourcePublicationId)) {
    try { credited=await recognizePublishedProofs(db,user,draft,data.raw); }
    catch { /* Optional origin metadata cannot interfere with saving work. */ }
  }
  return json({ draft:readStructure(draft), ...(credited?{credited}:{}),
    ...(!autosave && data.forPublication===true ? {checkerVersions} : {}) }, id ? 200 : 201);
}

// Imports in an .ada file are flattened in dependency order. The editor keeps
// the manuscript text in "source", and displays, cover and ancestry separately.
const builtins = new Map(editions.map(item => [item.id, item]));
function builtinInfo({ path, ...item }) {
  const ancestors = new Set();
  for (const id of item.parents) {
    for (const parent of builtinInfo(builtins.get(id)).ancestors) ancestors.add(parent);
    ancestors.add(id);
  }
  return { ...item, ancestors: [...ancestors], adaGenerated:false };
}
async function asset(env, url, edition) {
  const response = await env.ASSETS.fetch(new Request(new URL(edition.path, url)));
  requireValue(response.ok, 'This edition is temporarily unavailable.', 503);
  return response.text();
}
function parseHeader(text) {
  try {
    // Stripping comments from the manuscript is safe only when they are valid headers.
    const data = JSON.parse(text);
    requireValue(data && typeof data === 'object', 'Invalid ADA document metadata.');
    return data;
  } catch {
    throw new Problem(422, 'Invalid ADA document metadata. Reopen and save it in the editor.');
  }
}
// Locate the cover in the original text. A cover correction must preserve
// every other byte, including the BOM, line endings and saved proof records.
function fileHeaders(raw) {
  // Keep the header offset for cover edits on historical editions.
  const mode = raw.match(/^\uFEFF?(\/\/ @use ADA_Boolean(?:\r\n?|\n))?/);
  let offset = mode[0].length;
  const eol = /\r\n?|\n/g;
  function take(prefix) {
    if (!raw.startsWith(prefix, offset)) return null;
    const start = offset + prefix.length;
    eol.lastIndex = start;
    const newline = eol.exec(raw);
    requireValue(newline, 'Missing manuscript after the document header.', 422);
    const header = raw.slice(start, newline.index);
    requireValue(!/[\u2028\u2029]/.test(header), 'Invalid metadata line break.', 422);
    offset = eol.lastIndex;
    return header;
  }
  const imports = take('// @imports ');
  const displays = take('// @displays v1 ');
  const coverStart = offset;
  const cover = take('// @cover v1 ');
  const coverEnd = offset;
  const proofs = take('// @proofs v1 ');
  return { boolean: !!mode[1], imports, displays, cover, proofs, coverStart, coverEnd, offset };
}
function splitFile(raw) {
  const headers = fileHeaders(raw);
  const body = raw.slice(headers.offset).replace(/\r\n?/g, '\n');
  const read = key => headers[key] === null ? null : parseHeader(headers[key]);
  const imports = read('imports'), displays = read('displays'), cover = read('cover');
  // This editor cache travels with the saved file. It is neither part of the
  // imported theory's identity nor evidence that a proof passed at submission.
  const proofs = read('proofs');
  if (proofs) {
    requireValue(!Array.isArray(proofs), 'Invalid saved proof metadata.', 422);
    safeMetadata(proofs);
  }
  if (displays) requireValue(Array.isArray(displays.entries) && typeof displays.enabled === 'boolean',
    'Invalid ADA display settings.', 422);
  if (cover) validateCover(cover);
  return { body, imports, boolean: headers.boolean, displays, cover, proofs };
}
async function unpack(header, snapshots) {
  if (!header) return [];
  if (Array.isArray(header)) return header;
  requireValue(typeof header.gzip === 'string', 'Invalid theory import header.', 422);
  try {
    const saved=snapshots?.get(header.gzip);
    if (saved) return saved;
    const binary=atob(header.gzip);
    const bytes=new Uint8Array(binary.length);
    for (let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
    const stream = new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'));
    const list = parseHeader(await readLimited(stream, 12 * 1024 * 1024));
    requireValue(Array.isArray(list), 'Invalid theory import list.', 422);
    snapshots?.set(header.gzip,list);
    return list;
  } catch (err) {
    if (err instanceof Problem) throw err;
    throw new Problem(422, 'Could not decode the inherited theories.');
  }
}

// Each bundled manuscript is read only once per isolate, when needed.
const fingerprints = new Map();
async function fingerprint(env, url, edition) {
  if (!fingerprints.has(edition.id)) {
    const { body, boolean, displays } = splitFile(await asset(env, url, edition));
    fingerprints.set(edition.id, { hash: await manuscriptHash(body, displays), boolean });
  }
  return fingerprints.get(edition.id);
}
const unverified = 'Every inherited theory must match a published edition. Reload it using Inherit theory.';
async function resolveImport(env, url, item) {
  const hash = await manuscriptHash(item.source, item.displays);
  const id = item.publicationId;
  requireValue(id == null || (typeof id === 'string' && id.length <= 64 && id), unverified, 422);
  // Legacy files lack IDs. Resolve these by exact body digest, never by display
  // title or filename. Explicit IDs always pin one particular edition.
  for (const edition of editions) {
    if (id && id !== edition.id) continue;
    const known = await fingerprint(env, url, edition);
    if (known.hash === hash && !known.boolean) return builtinInfo(edition);
  }
  // A child can contain an earlier, exact snapshot of this same edition.
  // Accept only digests recorded by a successful update. A supplied ID
  // alone never authorizes a modified source or a new ancestor.
  const select = `SELECT id, ancestors, manuscript_hash,
    json_extract(proof_stats,'$.editionState.previousSources') AS previous
    FROM publications WHERE use_boolean=0 AND (manuscript_hash=? OR EXISTS (
      SELECT 1 FROM json_each(proof_stats,'$.editionState.previousSources') s,
        json_each(s.value,'$.hashes') h WHERE h.value=?))`;
  const rows = id ? await env.DB.prepare(select + ' AND id=?').bind(hash, hash, id).all() :
    await env.DB.prepare(select + ' LIMIT 2').bind(hash, hash).all();
  requireValue(rows.results.length === 1, unverified, 422);
  const match = rows.results[0];
  const lineages=(JSON.parse(match.previous)||[]).filter(s=>s.hashes.includes(hash)).map(s=>s.ancestors);
  if (match.manuscript_hash===hash) lineages.push(JSON.parse(match.ancestors));
  return {id:match.id,lineages};
}

// This is an integrity check on the library's references, not a proof checker.
// Document data remains inert JSON in this API. Readers must render it as text.
function safeMetadata(value, depth = 0) {
  requireValue(depth <= 24, 'Metadata nesting is too deep.', 422);
  if (typeof value === 'string') {
    requireValue(!/<\s*(?:script|iframe|object|embed)\b|\\(?:write18|input|openin|openout|read|catcode|immediate|include|usepackage)\b/i.test(value),
      'Executable content and external file commands are not supported in publications.', 422);
  } else if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      requireValue(!['__proto__','prototype','constructor'].includes(key), 'Invalid metadata key.', 422);
      safeMetadata(value[key], depth + 1);
    }
  }
}
const coverLimits = { title:140, author:500, address:2000, abstract:12000, msc:1000, acknowledgements:12000 };
function validateCover(cover) {
  requireValue(cover && typeof cover === 'object' && !Array.isArray(cover) &&
    typeof cover.title === 'string' && cover.title.trim() && !/[\x00-\x1f\x7f\u0085\u2028\u2029]/.test(cover.title),
    'Enter a single-line title in Edit cover.', 422);
  for (const [key, value] of Object.entries(cover)) {
    requireValue(Object.hasOwn(coverLimits, key) && typeof value === 'string' && !value.includes('\0'),
      'Invalid cover field.', 422);
    requireValue(value.length <= coverLimits[key], 'Use at most '+coverLimits[key]+' characters for '+key+'.', 422);
  }
}
function rejectBoolean(value) {
  requireValue(!value?.boolean && !value?.useBoolean,
    'The Boolean add-on is no longer supported for new publications.', 422);
}
// Edition numbers and titles do not establish identity. Resolve every changed
// pair in one query, even when multiple imports share a prerequisite.
async function unrelatedEdition(db, changes) {
  if (!changes.length) return;
  const ids=[...new Set(changes.flatMap(({from,to})=>[from,to]))];
  const rows=await db.prepare(`SELECT p.id,${series('p')} AS family FROM publications p
    WHERE p.id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(ids)).all();
  const families=new Map(rows.results.map(row=>[row.id,row.family]));
  return changes.find(({from,to})=>!families.has(from) || families.get(from)!==families.get(to));
}
// Extension arrows are provenance carried by the receiving manuscript.
// They do not install a proof, admit an axiom, or add to either ancestry.
// Check the actual theorem statement against the cited public edition. Its
// proof is local and is part of the normal publication proof inventory.
async function extensionSources(env,url,body) {
  const links=[...body.matchAll(/^ *# Extends \[([\w-]{1,128})\] (all|\d+\.\d+) · [^\n]*\n([^\n]+)/gm)];
  if (!links.length) return [];
  requireValue(links.length<=30,'Use at most 30 published extensions per manuscript.',413);
  const ids=new Set();
  for(const [,id,target,line] of links){
    const builtin=builtins.get(id);
    const raw=builtin?await asset(env,url,builtin):
      await readSource(env.DB,await env.DB.prepare('SELECT raw FROM publications WHERE id=?').bind(id).first('raw'));
    requireValue(raw,'A cited extension source is unavailable. Select the published edition again or keep the proof as a local theorem.',422);
    const manuscript=splitFile(raw);
    const header=/^Theorem\s+(\d+\.\d+)(?:\s+\([^()]*\))?\.\s+(.+)\.$/i.exec(line.trim());
    const problem='The theorem following the extension marker must match the cited result. Reinsert it with Extend a theory or remove its marker to keep an independent proof.';
    requireValue(header,problem,422);
    let statement;
    try{
      statement=ADAExtend.compile({source:manuscript.body,number:header[1],target}).statement;
    }catch{throw new Problem(422,problem)}
    const normalized=text=>text.trim().replace(/\s+/g,' ').replace(/^(For any|If |There exists|We have)/,v=>v.toLowerCase());
    requireValue(normalized(header[2])===normalized(statement),problem,422);
    ids.add(id);
  }
  return [...ids];
}

// The archive needs every module in verification order. The source of an
// extraction, however, is a sibling and contributes no inherited premises.
// Resolve the directive with the reader's grammar, including title aliases.
function extractionAlias(body, imports, displays) {
  const marker=/^ *Extract[ \t]+from[ \t]+Theory[ \t]+.*$/im.exec(body);
  if (!marker) return;
  // A valid directive precedes every deduction. Avoid building a second
  // copy of a large proof plan just to resolve the two opening commands.
  const prefix=body.slice(0,marker.index+marker[0].length);
  const {units}=draftProofCommands(prefix,imports,displays,'65');
  const first=units[0]?.commands[0]?.[1], next=units[1]?.commands[0]?.[1];
  if (first?.startsWith('Theory !named ') && next?.startsWith('Extract from Theory '))
    return next.slice('Extract from Theory '.length);
}

async function validatePublication(env, url, raw, snapshots, staged) {
  const manuscript = splitFile(raw);
  rejectBoolean(manuscript);
  const { body, imports, displays, cover } = manuscript;
  // A leading tab also marks a comment in the editor's source grammar.
  const first = body.split('\n').find(row => row.trim() && !/^ *\t|^\s*(?:#|\/\/)/.test(row));
  requireValue(first && /^\s*Theory\b(?:\s|[:.(]|$)/i.test(first),
    'Only a Theory can be published. Start the manuscript with a Theory heading.', 422);
  requireValue(!/^\s*\/\/\s*@(imports|use|displays|cover|proofs)\b/im.test(body),
    'Unexpected ADA header inside a manuscript.', 422);
  safeMetadata([body, displays, cover]);
  const list = await unpack(imports,snapshots);
  requireValue(list.length <= 30, 'Too many embedded dependencies for one publication.', 413);
  const records = new Map(), lineage = new Map(), changes = [];
  for (const item of list) {
    rejectBoolean(item);
    requireValue(item && item.inherited === true && !item.python && !item.branch,
      'Only published, inherited theories can accompany a publication. Remove local imports and extensions.', 422);
    requireValue(['title', 'source', 'filename', 'alias'].every(k => typeof item[k] === 'string') &&
      /^[a-z_]\w*$/i.test(item.alias) && !records.has(item.alias) &&
      (item.parents === undefined || Array.isArray(item.parents)), 'Invalid inherited theory data.', 422);
    safeMetadata(item);
    // Imported bodies cannot carry the grammar marker as a comment.
    requireValue(!item.source.startsWith(groupedHeader),unverified,422);
    // During a split a prerequisite may be a private, server-built
    // snapshot awaiting the same atomic commit as this manuscript.
    const pending = staged?.get(item.publicationId);
    if (pending) requireValue(await manuscriptHash(item.source,item.displays)===pending.hash,unverified,422);
    const matched = pending || await resolveImport(env, url, item);
    const claimed = (item.parents || []).map(alias => records.get(alias));
    let valid;
    if (Object.hasOwn(item,'boundAncestors')) {
      // The marker records the original ordered IDs for this exact source.
      // The parent aliases identify the editions actually checked together.
      const original=item.boundAncestors;
      valid=item.publicationId===matched.id && Array.isArray(original) &&
        original.length>0 && original.length===claimed.length && claimed.every(Boolean) &&
        new Set(original).size===original.length &&
        matched.lineages?.some(ids=>ids.length===original.length && ids.every((id,i)=>id===original[i])) &&
        original.some((id,i)=>id!==claimed[i]);
      if (valid) original.forEach((from,i)=>{
        if (from!==claimed[i]) changes.push({from,to:claimed[i],alias:item.alias});
      });
    } else {
      // An in-place update can add prerequisites to an existing parent.
      // Accept the original plan or its closure through the earlier imports.
      valid=(matched.lineages||[matched.ancestors]).some(required=>{
        if (!required.every(id=>claimed.includes(id))) return false;
        if (claimed.length===required.length) return true;
        const expanded=new Set(required.flatMap(id=>[id,...(lineage.get(id)||[])]));
        return claimed.length===expanded.size && claimed.every(id=>expanded.has(id));
      });
    }
    requireValue(valid && new Set(claimed).size===claimed.length,
      'The prerequisites of '+item.alias+' differ from those in the published copy. Check the inherited editions.',422);
    lineage.set(matched.id,[...new Set(claimed.flatMap(id=>[id,...(lineage.get(id)||[])]))]);
    records.set(item.alias, matched.id);
  }
  const ancestors = [...new Set(records.values())];
  requireValue(ancestors.length === records.size, 'An inherited edition appears twice.', 422);
  // Consecutive extractions all reopen on the same common parent. Only
  // the final source is cited directly by this edition.
  let inherited=list.length;
  const alias=extractionAlias(body,list,displays);
  if (alias) {
    requireValue(alias===list.at(-1)?.alias,'Extract from the last published theory by its alias.',422);
    while (--inherited>0) {
      const item=list[inherited];
      if (extractionAlias(item.source,list.slice(0,inherited),item.displays)!==list[inherited-1].alias) break;
    }
  }
  const direct=ancestors.slice(0,inherited);
  const indirect=new Set(direct.flatMap(id=>lineage.get(id)));
  const extractions=alias?[ancestors.at(-1)]:[];
  const mismatch=await unrelatedEdition(env.DB,changes);
  if (mismatch) throw new Problem(422,'A prerequisite of '+mismatch.alias+' does not belong to the required publication history.');
  return { ancestors, parents: direct.filter(id => !indirect.has(id)), extractions, hash: await manuscriptHash(body,displays),
    cover, body, imports:list, displays, proofs:manuscript.proofs, extensions:await extensionSources(env,url,body) };
}

// The publication author reports the check for a specific saved revision.
// Only an independent check outside this API can set Library provenance.
async function publicationProofs(report, raw, body, imports, scans) {
  const retry = 'Reload the editor and check this revision using Publish.';
  requireValue(currentChecker(report), retry, 422);
  const { axioms, theorems, confirmed, stamps } = report;
  const limit = 1 + (raw.match(/\r\n?|\n/g) || []).length;
  requireValue([axioms,theorems,confirmed].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=limit) &&
    axioms+theorems<=limit && confirmed<=theorems && Array.isArray(stamps) &&
    stamps.length===confirmed && stamps.every(n=>typeof n==='string' && n.length<=48 && /^\d+(?:\.\d+)+$/.test(n)) &&
    new Set(stamps).size===confirmed, retry, 422);
  const sourceHash = await digest(raw);
  requireValue(report.sourceHash===sourceHash, 'The checked source differs from this draft. Check the saved revision again.', 409);
  requireValue(report.complete===true && confirmed===theorems,
    'Every proof must pass before publication. Check this draft again using Publish.', 422);
  // Reconstruct the expected inventory from the saved text. A report cannot
  // omit a theorem by lowering its total or substituting another claim's ID.
  // Leo can close a subargument immediately before QED. Read its markers
  // with the same paragraph grammar that produced the checked commands.
  const {displays}=fileHeaders(raw);
  const expected=manuscriptDeclarations(body, imports, scans, displays&&parseHeader(displays));
  requireValue(!expected.unfinished && expected.counts.axioms===axioms &&
    expected.counts.theorems===theorems && expected.stamps.every((n,i)=>stamps[i]===n),
    'The proof report must cover every declaration in this draft. Check it again using Publish.', 422);
  return {version:report.version,...(Object.hasOwn(report,'kernel') ? {kernel:report.kernel} : {}),
    sourceHash,axioms,theorems,confirmed,stamps,provenance:'publisher'};
}
// Origin metadata is optional. A malformed or obsolete editor record cannot
// grant a badge or prevent publication of a successfully checked manuscript.
export async function generatedSourceHash(raw, report, manuscript) {
  try {
    if (!manuscript) {
      if (await digest(raw)!==report.sourceHash) return '';
      manuscript=splitFile(raw);
      if (manuscript.boolean || !manuscript.proofs) return '';
      manuscript.imports=await unpack(manuscript.imports);
    }
    return entirelyGenerated(manuscript,report) ? report.sourceHash : '';
  } catch {
    return '';
  }
}

const publicationFields = 'id, title, author, edition, parents, ancestors, summary, published_at AS publishedAt, substr(structure_lines,1,1) AS structure, substr(structure_lines,-32) AS standardCode';
const publicRows = 'publications p LEFT JOIN publication_covers c ON c.publication_id=p.id';
const displayTitle = "COALESCE(json_extract(c.cover,'$.title'),p.title)";
// For the editions verified before the editor recorded the property, require
// both the exact source and its independently replayed archive. The same ID
// may later hold a different proof. Never pass these lookup keys to clients.
const standardFields = `substr(p.structure_lines,-32) AS standardCode,
  json_extract(p.proof_stats,'$.sourceHash') AS standardSource,
  COALESCE(json_extract(p.proof_stats,'$.kernel'),'53') AS structureKernel,
  CASE WHEN ${completedProofReport}
    THEN (SELECT a.payload_hash FROM publication_python a WHERE ${matchingArchive}) END AS standardArchive`;
function editionStructure({standardCode,standardSource,standardArchive,structureKernel,standard,freeSlots,saturationVersion,saturationBadge,saturationKernel,...row}) {
  const verified=structureKernel==='57' && Object.hasOwn(standardEditions,standardSource) && standardEditions[standardSource]===standardArchive;
  // A draft scan can use a newer kernel than its publication. Only expose
  // evidence supported by the actual edition and its matching archive.
  const flags=specialisationFlags(standardCode);
  if(flags.saturationVersion===60 && (!standardArchive||structureKernel!==(flags.saturationKernel??'60'))){
    delete row.structure;
    delete row.structureLines;
    return row;
  }
  // A private draft may retain its own credit. A publication always takes
  // credit from its proof records, independently of the structure report.
  delete flags.adaGenerated;
  const oldStandard=standardArchive&&['57','58','59','60','61','62','63','64','65'].includes(structureKernel);
  if(!oldStandard)delete flags.standard;
  const hasFreeSlots=standardArchive && ['58','59','60','61','62','63','64','65'].includes(structureKernel);
  if (!hasFreeSlots) delete flags.freeSlots;
  if (verified) flags.standard=true;
  for (const line of row.structureLines||[]) if (line) {
    if (!oldStandard || verified) delete line.standard;
    if (!hasFreeSlots) delete line.freeSlots;
  }
  return {...row,...flags};
}
const displayFields = `p.id, ${displayTitle} AS title, p.author, p.edition, p.parents, p.ancestors, ${generatedField},
  p.manuscript_hash AS manuscriptHash, substr(p.structure_lines,1,1) AS structure, ${standardFields},
  (SELECT a.deductions FROM publication_python a WHERE ${matchingArchive}) AS deductions,
  COALESCE(json_extract(c.cover,'$.abstract'),p.summary) AS summary, p.published_at AS publishedAt`;
// A history starts with its original draft. Subsequent editions may come from
// other private drafts. Keep that key internal, including in author-only APIs.
const series = alias => `COALESCE(${alias}.series_id, ${alias}.draft_id)`;
const latestId = `(SELECT newer.id FROM publications newer WHERE ${series('newer')}=${series('p')}
                   ORDER BY newer.edition DESC LIMIT 1)`;
const linkedSeries = `(SELECT ${series('prev')} FROM publications prev
                       WHERE prev.draft_id=d.id OR prev.series_id=d.id ORDER BY prev.edition DESC LIMIT 1)`;
const sourceSeries = `(SELECT ${series('src')} FROM publications src JOIN drafts orig ON orig.id=src.draft_id
                       WHERE src.id=d.source_publication_id AND orig.owner=d.owner)`;
const titleKey = value => value.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();

async function savedManuscript(raw, snapshots) {
  const manuscript=splitFile(raw);
  manuscript.imports=await unpack(manuscript.imports,snapshots);
  return manuscript;
}

// Proof ownership is local. Do not infer ownership from an ancestor's
// badge, or use this data to approve the proof of a theorem.
async function savedProofStamps(row, manuscript, report=JSON.parse(row.proof_stats), readOnly=false, methods) {
  if (!completeOriginReport(report) || (!readOnly && !currentChecker(report))) return [];
  function indexed(stamps) {
    if (!methods || !stamps.length || !manuscript) return stamps;
    // A sealed source strategy takes precedence over the index. Without
    // one, the plan can only supply missing automatic naming records.
    const entries=manuscript.proofs?.strategies;
    const stored=report.editionState?.adaStrategies;
    if ((Array.isArray(entries) && entries.length) ||
        (stamps.some(stamp=>!stored?.[stamp]) && /introduce|definition/i.test(manuscript.body)))
      Object.assign(methods,proofStrategies(manuscript,report,stamps));
    return stamps;
  }
  if (row.adaGenerated) return indexed(report.stamps);
  if (report.sourceHash!==await digest(row.raw)) return [];
  const saved=report.editionState?.adaProofs;
  if (Array.isArray(saved)) {
    const credited=new Set(saved);
    return indexed(report.stamps.filter(stamp=>credited.has(stamp)));
  }
  // For a legacy read the reader can validate the record in its local plan.
  // Only writes may rebuild a missing index in this Worker.
  if (readOnly) return null;
  // Recover both stamps and methods while the legacy proof plan is live.
  try { return generatedProofStamps(manuscript || await savedManuscript(row.raw),report,undefined,undefined,methods); }
  catch { return []; }
}

// Reading a publication must be independent of the cost of checking or
// parsing it. Use the saved proof index, even on a cold request for a very
// large edition. Optional records absent from the index travel in the file.
export async function proofDetails(db,row,updating=false) {
  const report=JSON.parse(row.proof_stats);
  const adaStrategies={};
  const adaProofs=await savedProofStamps(row,row.manuscript,report,!updating,updating?adaStrategies:undefined);
  if (adaProofs===null) return {adaProofs:[],adaStrategies:{},recoverProofOrigins:true};
  function addStored(records) {
    if (!records) return;
    for (const stamp of adaProofs) {
      if (records[stamp] && !adaStrategies[stamp]?.strategy) adaStrategies[stamp]=records[stamp];
    }
  }
  addStored(report.editionState?.adaStrategies);
  let previousLog;
  if (row.edition>1 && Object.keys(adaStrategies).length<adaProofs.length) {
    // Same history, identical local manuscript hash and ordered proof stamps.
    // Select only indexed methods, never fetch or analyse another manuscript.
    const prior=await db.prepare(`SELECT prior.id,prior.ada_source_hash AS sourceHash,
        json_extract(prior.proof_stats,'$.editionState.adaStrategies') AS methods
      FROM publications p JOIN publications prior ON ${updating?currentOrigins.earlierProofs:earlierProofs}
      WHERE p.id=? AND json_extract(p.proof_stats,'$.sourceHash')=?
        AND (json_type(prior.proof_stats,'$.editionState.adaStrategies')='object'
          OR instr(prior.raw,'"strategySeal"')>0)
      ORDER BY prior.edition DESC LIMIT 1`).bind(row.id,report.sourceHash).first();
    if (prior?.methods) addStored(JSON.parse(prior.methods));
    // A legacy predecessor can carry the only sealed log. Supply its public
    // address for optional recovery after first paint, never its whole file.
    if (prior && !updating && Object.keys(adaStrategies).length<adaProofs.length)
      previousLog={id:prior.id,sourceHash:prior.sourceHash};
  }
  return {adaProofs,adaStrategies,...(previousLog?{previousLog}:{})};
}

// A private save may advance the revision or replace the proof-status
// header. Do not associate any other draft edits with a public snapshot.
function sameManuscript(left,right) {
  const a=fileHeaders(left),b=fileHeaders(right);
  return left.slice(0,a.coverEnd)===right.slice(0,b.coverEnd) &&
    left.slice(a.offset)===right.slice(b.offset);
}

const ownedSeries=`FROM drafts d
    JOIN publications p ON ${series('p')}=COALESCE(${linkedSeries},${sourceSeries})
    JOIN drafts owner ON owner.id=p.draft_id AND owner.owner=d.owner`;

async function exactDraftEdition(db,user,draft) {
  const exact=await db.prepare(`SELECT p.id,p.edition,p.proof_stats,${generatedField}
    FROM publications p JOIN drafts d ON d.id=p.draft_id AND d.revision=p.revision AND d.raw=p.raw
    WHERE p.draft_id=? AND p.revision=? AND d.owner=?`)
    .bind(draft.id,draft.revision,user.id).first();
  if (exact) return {...exact,raw:draft.raw};
  const row=await db.prepare(`SELECT p.id,p.edition,p.raw,p.proof_stats,${generatedField}
    ${ownedSeries} WHERE d.id=? AND d.owner=? AND d.revision=? AND p.id=${latestId}`)
    .bind(draft.id,user.id,draft.revision).first();
  if (!row) return;
  row.raw=await readSource(db,row.raw);
  if (row.raw===draft.raw) return row;
  // If only the header changed, require matching sealed origins on every
  // proof. A handwritten or partially attributed draft stays independent.
  try {
    if (!row.adaGenerated || !sameManuscript(row.raw,draft.raw)) return;
    const report=JSON.parse(row.proof_stats);
    row.manuscript=await savedManuscript(row.raw);
    const incoming=await savedManuscript(draft.raw);
    if (matchingDraftProofStamps(row.manuscript,report,incoming).length===report.theorems) return row;
  } catch { /* A missing or invalid optional record cannot prevent opening a draft. */ }
}

async function recognizePublishedProofs(db,user,draft,raw) {
  const row=await db.prepare(`SELECT p.id,p.raw,p.proof_stats ${ownedSeries}
    WHERE d.id=? AND d.owner=? AND d.revision=? AND p.id=${latestId}
      AND ${checkedEdition}
      AND coalesce(p.ada_source_hash,'')<>json_extract(p.proof_stats,'$.sourceHash')`)
    .bind(draft.id,user.id,draft.revision).first();
  if (!row) return;
  const report=JSON.parse(row.proof_stats);
  row.raw=await readSource(db,row.raw);
  if (report.sourceHash!==await digest(row.raw)) return;
  const current=await savedManuscript(row.raw);
  const prior=await savedProofStamps(row,current);
  const incoming=await savedManuscript(raw);
  const methods={};
  const matches=matchingDraftProofStamps(current,report,incoming,methods);
  const all=new Set([...prior,...matches]);
  if (all.size===prior.length && all.size!==report.theorems) return;
  const adaProofs=report.stamps.filter(stamp=>all.has(stamp));
  const complete=adaProofs.length===report.theorems;
  const state=report.editionState??={};
  state.adaProofs=adaProofs;
  for (const stamp of matches) if (!prior.includes(stamp) && methods[stamp]?.strategy) {
    (state.adaStrategies??={})[stamp]=methods[stamp];
  }
  const changed=await db.prepare(`UPDATE publications SET
      proof_stats=?,ada_source_hash=?
    WHERE id=? AND proof_stats=? AND EXISTS(
      SELECT 1 FROM drafts WHERE id=? AND owner=? AND revision=?)
    RETURNING id`).bind(encodeProofReport(report),complete?report.sourceHash:'',
      row.id,row.proof_stats,draft.id,user.id,draft.revision).first();
  if (changed) return {id:row.id,adaGenerated:complete,
    sameManuscript:matches.length===report.theorems && sameManuscript(row.raw,raw)};
}

const changedEdition='The edition changed. Reopen it and review your changes before updating.';
async function updateTarget(db,id,user,snapshots) {
  const row=await db.prepare(`SELECT p.id,p.draft_id,p.edition,p.raw,p.ancestors,p.parents,p.manuscript_hash,
      p.proof_stats,p.use_boolean,${currentOrigins.generatedField},${series('p')} AS family,${latestId} AS latest,
      c.cover AS overlay,COALESCE(c.revision,0) AS coverRevision
    FROM ${publicRows} JOIN drafts d ON d.id=p.draft_id
    WHERE p.id=? AND d.owner=?`).bind(id,user.id).first();
  requireValue(row,'Publication not found.',404);
  requireValue(row.latest===id,changedEdition,409);
  row.storedRaw=row.raw; // The conditional update compares the actual stored value.
  row.raw=await readSource(db,row.storedRaw);
  row.sourceHash=await digest(row.raw);
  row.manuscript=await savedManuscript(row.raw,snapshots);
  row.manuscript.ancestors=JSON.parse(row.ancestors);
  return row;
}

// An existing child may still embed the pre-update source, so walk the
// current public graph recursively rather than trusting its old closure.
const dependencies=`WITH RECURSIVE deps(id) AS (
  SELECT value FROM json_each(?)
  UNION SELECT a.value FROM deps JOIN publications p ON p.id=deps.id, json_each(p.ancestors) a
)`;
async function compareEdition(db,target, manuscript, scans) {
  const original=target.manuscript;
  if (target.use_boolean)
    return {compatible:false,reason:'This edition uses the retired Boolean add-on. Publish a new edition.'};
  // An author may explicitly move a prerequisite to another published
  // edition of the same theory. Preserve every existing prefix and its
  // order. Never infer a history from a shared title or manuscript.
  const slots=new Map(manuscript.imports.map((item,i)=>[item.alias,i]));
  let previous=-1;
  const changes=[];
  for (const [i,item] of original.imports.entries()) {
    const position=slots.get(item.alias);
    if (position==null || position<=previous)
      return {compatible:false,reason:'The inherited prefix '+item.alias+' was removed or reordered. Publish a new edition.'};
    previous=position;
    const from=original.ancestors[i],to=manuscript.ancestors[position];
    if (from!==to) changes.push({from,to,alias:item.alias});
  }
  const mismatch=await unrelatedEdition(db,changes);
  if (mismatch)
    return {compatible:false,reason:'The inherited prefix '+mismatch.alias+' now refers to a different theory. Publish a new edition.'};
  if (changes.length || manuscript.ancestors.length>original.ancestors.length) {
    const cycle=await db.prepare(dependencies+' SELECT id FROM deps WHERE id=?')
      .bind(JSON.stringify(manuscript.ancestors),target.id).first();
    if (cycle) return {compatible:false,reason:'This edition cannot inherit itself. Publish a new edition.'};
  }
  // Keep the real edition IDs for the declaration comparison. A physical
  // reference inside a statement must still resolve to its original target.
  try { return editionChanges(target.manuscript,manuscript,scans); }
  catch { throw new Problem(422,'Cannot compare the declarations. Check the manuscript and its numbering.'); }
}
async function updateOptions(request,url,env,id,user) {
  await rate(env.DB,'review-update',user.id,120);
  const {raw}=await input(request,workspaceBody(user));
  requireValue(typeof raw==='string' && raw.trim() && fitsWorkspace(user,raw),
    'Choose an ADA manuscript within the workspace size limit.');
  // Only share byte-identical compressed imports within this request.
  // The submitted dependencies still undergo full validation.
  const snapshots=new Map();
  const target=await updateTarget(env.DB,id,user,snapshots);
  const next=await validatePublication(env,url,raw,snapshots);
  const {compatible,reason}=await compareEdition(env.DB,target,next);
  return json({allowed:compatible,reason,sourceHash:target.sourceHash,coverRevision:target.coverRevision});
}

async function publicationOptions(request, db, user) {
  const data = await input(request, 4096);
  const draftId = optionalId(data.draftId);
  const sourceId = optionalId(data.sourcePublicationId);
  requireValue(typeof data.title === 'string' && data.title.length <= 140, 'Check your theory title.');
  const draft = draftId && await db.prepare(`SELECT ${linkedSeries} AS linked, d.source_publication_id AS source
      FROM drafts d WHERE d.id=? AND d.owner=?`).bind(draftId, user.id).first();
  requireValue(!draftId || draft, 'Draft not found.', 404);
  // A source edition can itself be historical. Resolve it to the latest
  // edition of this author's series before previewing the next number.
  const rows = await db.prepare(`SELECT p.id, ${displayTitle} AS title, 'v'||p.edition AS version, p.next_edition, ${generatedField}, substr(p.structure_lines,1,1) AS structure, ${standardFields},
      ${series('p')} AS family, ${series('p')}=(SELECT ${series('src')} FROM publications src WHERE src.id=?) AS origin
    FROM ${publicRows} JOIN drafts owner ON owner.id=p.draft_id
    WHERE owner.owner=? AND p.id=${latestId} ORDER BY p.published_at DESC, p.id`)
    .bind(draft?.source || sourceId, user.id).all();
  const choices = rows.results.map(editionStructure).map(({id, title, version, next_edition, adaGenerated,structure,saturationVersion,saturationBadge,saturationKernel}) =>
    ({id,title,version,adaGenerated:!!adaGenerated,...(saturationVersion?{saturationVersion,saturationBadge,saturationKernel}:structure==='S'?{structure}:{}),
      ...(next_edition ? {nextVersion:'v'+next_edition} : {})}));
  const linked = choices[rows.results.findIndex(row => row.family === draft?.linked)] || null;
  const source = rows.results.find(row => row.origin);
  const key = titleKey(data.title);
  const matches = choices.filter(p => titleKey(p.title) === key);
  const suggestedId = linked?.id || source?.id || (matches.length === 1 ? matches[0].id : null);
  return json({ linked, suggestedId, choices });
}
function published(record) {
  const {edition,parents,ancestors,proof_stats,adaGenerated,...row}=editionStructure(record);
  const stats = proof_stats ? JSON.parse(proof_stats) : null;
  const state = stats?.editionState;
  // Internal write tokens and proof-by-proof records are not catalogue data.
  if (stats) delete stats.editionState;
  return { ...row, adaGenerated:!!adaGenerated, latestId:row.latestId||row.id, version:'v'+edition,
    parents:JSON.parse(parents), ancestors:JSON.parse(ancestors),
    ...(state?.split ? {split:state.split} : {}),
    ...(state?.extensions?.length ? {extends:state.extensions} : {}),
    ...(state?.extractions?.length ? {extractions:state.extractions} : {}),
    ...(state?.updateId ? {updated:true,previousSources:state.previousSources,
      previousManuscriptHashes:[...new Set(state.previousSources.flatMap(s=>s.hashes))].filter(h=>h!==row.manuscriptHash)} : {}),
    kernel:stats ? reportKernel(stats) : null, proofStats:stats };
}
async function catalogue(env, url, id) {
  if (!id) {
    const builtinList = editions.filter(e => !e.legacy).map(builtinInfo);
    // Series identity survives title and draft changes.
    // For the map, resolve former IDs in the same snapshot as the visible nodes.
    const history = url.searchParams.get('history')==='1';
    const map = url.searchParams.get('map')==='1';
    const rows = await env.DB.prepare('SELECT '+displayFields+', '+
      (history||map?latestId:'p.id')+" AS latestId, json_remove(proof_stats,'$.sourceHash','$.stamps','$.editionState.adaProofs','$.editionState.adaStrategies') AS proof_stats "+
      'FROM '+publicRows+' '+(history||map?'':'WHERE p.id='+latestId+' ')+'ORDER BY published_at DESC, id').all();
    const publications = [...builtinList];
    const aliases = {};
    for (const row of rows.results) {
      if (row.latestId!==row.id) {
        if (map) aliases[row.id]=row.latestId;
        if (!history) continue;
      }
      publications.push(published(row));
    }
    return json(map ? {publications,aliases} : {publications});
  }
  if (builtins.has(id)) {
    const item = builtins.get(id);
    return json({ publication: { ...builtinInfo(item), raw: await asset(env, url, item) } });
  }
  return publicationDetail(env.DB, id);
}

function effectiveCover(headers, {title, summary, overlay}) {
  const original = headers.cover === null ? {} : parseHeader(headers.cover);
  const cover = Object.fromEntries(Object.keys(coverLimits).map(k => [k, original[k] || '']));
  return Object.assign(cover, {title, abstract:summary}, overlay && JSON.parse(overlay));
}

// Offer the latest public front matter to its author without changing their
// working copy or exposing the private draft-to-publication link to readers.
async function publishedCoverForDraft(db, id, user) {
  const row = await db.prepare(`SELECT p.id, p.edition, p.title, p.summary, p.raw, c.cover AS overlay, ${generatedField}, substr(p.structure_lines,1,1) AS structure, ${standardFields}
    FROM drafts d LEFT JOIN publications p ON ${series('p')}=COALESCE(${linkedSeries}, ${sourceSeries})
    LEFT JOIN publication_covers c ON c.publication_id=p.id
    WHERE d.id=? AND d.owner=? ORDER BY p.edition DESC LIMIT 1`).bind(id, user.id).first();
  requireValue(row, 'Draft not found.', 404);
  if (!row.id) return json({ publication:null });
  row.raw=await readSource(db,row.raw);
  const {structure,saturationVersion,saturationBadge,saturationKernel}=editionStructure(row);
  return json({ publication:{id:row.id, version:'v'+row.edition, adaGenerated:!!row.adaGenerated,
    ...(saturationVersion?{saturationVersion,saturationBadge,saturationKernel}:structure==='S'?{structure}:{}), cover:effectiveCover(fileHeaders(row.raw), row)} });
}

function withCover(raw, {coverStart, coverEnd}, cover) {
  // Use the same single-line serialization as the editor's headerJSON.
  const data = JSON.stringify(cover).replace(/[\u0085\u2028\u2029]/g,
    ch => '\\u'+ch.charCodeAt(0).toString(16).padStart(4,'0'));
  const eol = raw.match(/\r\n?|\n/)?.[0] || '\n';
  return raw.slice(0,coverStart)+'// @cover v1 '+data+eol+raw.slice(coverEnd);
}

async function updateCover(request, db, id, user) {
  await rate(db, 'cover', user.id, 60);
  const data = await input(request, 200000);
  requireValue(Object.keys(data).every(key => key === 'cover' || key === 'coverRevision') &&
    Number.isSafeInteger(data.coverRevision) && data.coverRevision >= 0, 'A cover revision is required.');
  validateCover(data.cover);
  safeMetadata(data.cover);
  const cover = Object.fromEntries(Object.entries(data.cover).map(([k,v])=>[k, v.replace(/\r\n?/g,'\n').trim()]));
  return publicationDetail(db, id, {owner:user.id, user, revision:data.coverRevision, cover});
}

// A revision here counts cover corrections only. Inspect the checked raw
// manuscript before applying any overlay to the reader's copy.
async function publicationDetail(db, id, edit) {
  const ownerCheck = 'EXISTS (SELECT 1 FROM drafts d WHERE d.id=p.draft_id AND d.owner=?)';
  const row = await db.prepare(`SELECT ${displayFields}, ${latestId} AS latestId, raw, proof_stats, p.structure_lines,
    EXISTS(SELECT 1 FROM publication_python a WHERE ${matchingArchive}
      AND a.parts=(SELECT COUNT(*) FROM publication_python_parts z WHERE z.publication_id=p.id)) AS pythonReady,
    c.cover AS overlay, COALESCE(c.revision,0) AS coverRevision FROM ${publicRows}
    WHERE p.id=?${edit ? ' AND '+ownerCheck : ''}`).bind(id,...(edit ? [edit.owner] : [])).first();
  requireValue(row, 'Publication not found.', 404);
  row.raw=await readSource(db,row.raw);
  const {overlay, ...record} = readStructure(row);
  record.pythonReady=!!record.pythonReady;
  Object.assign(record,await proofDetails(db,row));
  if (record.adaProofs.length && record.adaProofs.length===JSON.parse(row.proof_stats).theorems)
    record.adaGenerated=true;
  const headers = fileHeaders(record.raw);
  const cover = Object.assign(effectiveCover(headers, row), edit?.cover);
  if (overlay || edit) record.raw = withCover(record.raw, headers, cover);
  if (edit) {
    const stale = 'The cover changed. Reload the publication before editing it again.';
    requireValue(edit.revision === record.coverRevision, stale, 409);
    requireValue(fitsWorkspace(edit.user,record.raw), 'Shorten the cover to keep the file within the workspace size limit.', 413);
    // Recheck both ownership and the revision in the same statement as the write.
    const changed = await db.prepare(`
      INSERT INTO publication_covers (publication_id, revision, cover)
      SELECT p.id, ?, ? FROM ${publicRows}
      WHERE p.id=? AND ${ownerCheck} AND COALESCE(c.revision,0)=?
      ON CONFLICT(publication_id) DO UPDATE SET
        revision=excluded.revision, cover=excluded.cover, updated_at=CURRENT_TIMESTAMP
      RETURNING revision`)
      .bind(edit.revision+1, JSON.stringify(cover), id, edit.owner, edit.revision).first();
    requireValue(changed, stale, 409);
    record.coverRevision = changed.revision;
    record.title = cover.title;
    record.summary = cover.abstract;
  }
  // Only public identifiers and publication metadata leave the database.
  const history = await db.prepare(`SELECT p.id, ${displayTitle} AS title, 'v'||edition AS version, published_at AS publishedAt, ${generatedField}, substr(p.structure_lines,1,1) AS structure, ${standardFields}
    FROM ${publicRows} WHERE ${series('p')}=(SELECT ${series('ref')} FROM publications ref WHERE ref.id=?)
    ORDER BY edition DESC`).bind(id).all();
  const editions = history.results.map(editionStructure).map(({structure,...row}) => ({...row, ...(structure?{structure}:{}),
    adaGenerated:row.id===id?!!record.adaGenerated:!!row.adaGenerated}));
  return json({ publication: { ...published(record), cover, editions } });
}

// Only the independent edition checker populates publication_contexts.
// A publisher's report and the proof badges in a draft cannot authorize reuse.
async function publicationContext(db, url, id) {
  const unavailable = 'No verified context is available for this edition.';
  const hash = url.searchParams.get('hash');
  const validHash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
  requireValue(id ? hash===null : validHash(hash), unavailable, 404);
  // Resolve legacy imports against *all* published editions first. A duplicate
  // body remains ambiguous even if only one copy has an independent report.
  const {results: matches} = await db.prepare(`SELECT id, title, ancestors, manuscript_hash, use_boolean, raw, proof_stats
    FROM publications WHERE ${id ? 'id' : 'manuscript_hash'}=? LIMIT 2`).bind(id || hash).all();
  requireValue(matches.length===1, unavailable, 404);
  const edition = matches[0];
  edition.raw=await readSource(db,edition.raw);
  const stats = JSON.parse(edition.proof_stats);
  requireValue(stats?.provenance==='library' && currentChecker(stats) && stats.complete===true &&
    Number.isSafeInteger(stats.theorems) && stats.confirmed===stats.theorems &&
    Array.isArray(stats.stamps) && stats.stamps.length===stats.confirmed &&
    validHash(stats.planHash) && validHash(stats.contextHash) &&
    stats.sourceHash===await digest(edition.raw), unavailable, 404);

  // Never serve an incomplete backfill or concatenate chunks from two checks.
  const {results: chunks} = await db.prepare(`SELECT part, parts, gzip FROM publication_contexts
    WHERE publication_id=? AND checker_version=? AND source_hash=? AND ancestors=?
      AND plan_hash=? AND payload_hash=? ORDER BY part`)
    .bind(edition.id, stats.version, stats.sourceHash, edition.ancestors, stats.planHash, stats.contextHash).all();
  requireValue(chunks.length && chunks.every((row,i)=>row.part===i && row.parts===chunks.length), unavailable, 404);
  const gzip = chunks.map(row=>row.gzip).join('');
  requireValue(gzip.startsWith('H4sI') && await digest(gzip)===stats.contextHash, unavailable, 404);
  // An ancestor may since have gained a theorem. The checked context
  // still describes exactly the bodies embedded at the time of the check.
  const ancestors = JSON.parse(edition.ancestors);
  const ancestorBodies = [];
  if (ancestors.length) {
    const embedded=await unpack(splitFile(edition.raw).imports);
    requireValue(embedded.length===ancestors.length, unavailable, 404);
    for (const [i,item] of embedded.entries()) {
      requireValue(typeof item.source==='string' && (!item.publicationId || item.publicationId===ancestors[i]),
        unavailable,404);
      ancestorBodies.push({manuscriptHash:await manuscriptHash(item.source,item.displays), boolean:!!item.useBoolean});
    }
  }
  return json({context:{
    id:edition.id, title:edition.title, ancestors, ancestorBodies,
    manuscriptHash:edition.manuscript_hash, boolean:!!edition.use_boolean,
    version:stats.version, ...(Object.hasOwn(stats,'kernel') ? {kernel:stats.kernel} : {}),
    sourceHash:stats.sourceHash, provenance:'library',
    planHash:stats.planHash, contextHash:stats.contextHash, gzip
  }});
}

// Only a published edition can supply Python sources. No drafts, caller
// filenames, ZIP uploads or arbitrary executable dependencies are served.
async function pythonDownload(db,id) {
  const bytes=await storedPython(db,id);
  requireValue(bytes,'No saved Python download is available for this edition.',404);
  const book=await db.prepare(`SELECT ${displayTitle} AS title,p.edition FROM ${publicRows} WHERE p.id=?`).bind(id).first();
  const title=book.title.replace(/[^\p{Letter}\p{Number}_.-]+/gu,'_').replace(/^[._-]+|[._-]+$/g,'')||'Theory';
  const {read}=utf8.encodeInto(title,new Uint8Array(210));
  const filename=title.slice(0,read)+'_v'+book.edition+'_Python.zip';
  return new Response(bytes,{headers:{
    'Content-Type':'application/zip',
    'Content-Disposition':`attachment; filename="${filename.replace(/[^a-zA-Z0-9._-]/g,'_')}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    'Cache-Control':'public, max-age=0, must-revalidate',
    'X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"
  }});
}

// A read-only rendition of the same public ZIP. Unlike publicationContext,
// this endpoint never supplies logical evidence. It only carries Python text
// for export, attached to the exact bodies in the publisher's ordered chain.
async function pythonImports(db,id) {
  const missing='No compatible public Python modules are available.';
  const row=await db.prepare(`SELECT p.raw,p.proof_stats,p.ancestors,p.manuscript_hash,
      a.payload_hash,a.checker_version FROM publications p
      JOIN publication_python a ON a.publication_id=p.id
      WHERE p.id=? AND p.use_boolean=0 AND ${matchingArchive}`).bind(id).first();
  requireValue(row,missing,404);
  const raw=await readSource(db,row.raw);
  const report=JSON.parse(row.proof_stats);
  requireValue(currentChecker(report)&&report.version===row.checker_version&&
    report.confirmed===report.theorems&&Number.isSafeInteger(report.theorems)&&
    report.sourceHash===await digest(raw),missing,404);
  const manuscript=splitFile(raw), ancestors=JSON.parse(row.ancestors);
  const items=await unpack(manuscript.imports);
  requireValue(!manuscript.boolean&&items.length===ancestors.length&&
    await manuscriptHash(manuscript.body,manuscript.displays)===row.manuscript_hash,missing,404);
  const chain=[];
  for (const [i,item] of items.entries()) {
    requireValue(item?.inherited===true&&!item.python&&!item.useBoolean&&item.branch==null&&
      item.boundAncestors===undefined&&typeof item.source==='string'&&
      (item.publicationId==null||item.publicationId===ancestors[i]),missing,404);
    chain.push({id:ancestors[i],manuscriptHash:await manuscriptHash(item.source,item.displays)});
  }
  chain.push({id,manuscriptHash:row.manuscript_hash});
  const bytes=await storedPython(db,id,row.payload_hash), kernel=reportKernel(report);
  requireValue(bytes,missing,404);
  let bodies;
  try { bodies=await importedPython(bytes,chain.length,kernel); }
  catch { throw new Problem(404,missing); }
  return json({chain,kernel,version:report.version,pythonImports:bodies});
}

async function publish(request, url, env, user, updateId=null) {
  // This request contains the checked replay, not the manuscript itself.
  const data = await input(request, workspaceBody(user,16*1024*1024));
  rejectBoolean(data);
  rejectBoolean(data.python);
  const { draftId, revision, summary = '' } = data;
  requireValue(typeof draftId === 'string' && draftId.length <= 64 && Number.isSafeInteger(revision),
    'Choose a saved draft and revision.');
  requireValue(typeof summary === 'string' && summary.length <= 1200 && !summary.includes('\0'),
    'Use a summary of up to 1,200 characters.');
  const draft = await ownedDraft(env.DB, user, draftId);
  requireValue(draft.revision === revision, conflict, 409);
  await rate(env.DB, 'publish', user.id, 30);
  const snapshots=updateId ? new Map() : undefined;
  const scans=updateId ? new Map() : undefined;
  const manuscript = await validatePublication(env, url, draft.raw, snapshots);
  const { ancestors, parents, hash, cover, body, imports } = manuscript;
  // Read the same cover the editor exports. Legacy files without a cover
  // still use the saved draft title and optional older client summary.
  const title = cover ? cover.title.trim() : draft.title;
  const abstract = cover ? (cover.abstract || '').trim() : summary.trim();
  requireValue(title.length <= 140 && !/[\x00-\x1f\x7f]/.test(title) && !abstract.includes('\0'),
    'Check the title and abstract in Edit cover.', 422);
  const report = await publicationProofs(data.proofStats, draft.raw, body, imports, scans);
  // Old editors omitted both tags. A partially tagged request must never
  // silently pair a new certificate with a legacy Python runtime.
  requireValue(data.python && typeof data.python==='object' &&
    Object.hasOwn(data.python,'kernel')===Object.hasOwn(report,'kernel') &&
    reportKernel(data.python)===reportKernel(report) &&
    (!Object.hasOwn(data,'kernel') || data.kernel===reportKernel(report)) &&
    Object.keys(data.python).every(key=>['bodies','boolean','useBoolean','kernel'].includes(key)),
    'Use the same kernel for the proof check and Python files. Check the draft again using Publish.',422);
  if (updateId) {
    const target=await updateTarget(env.DB,updateId,user,snapshots);
    requireValue(!manuscript.extensions.includes(updateId),'A publication cannot extend itself.',422);
    requireValue(data.expectedSourceHash===target.sourceHash && data.coverRevision===target.coverRevision,
      changedEdition,409);
    const {compatible,reason}=await compareEdition(env.DB,target,manuscript,scans);
    requireValue(compatible,reason,422);
    return replaceEdition(env.DB,user,draft,target,manuscript,report,title,abstract,data.python);
  }
  const portable=portableOrigins(manuscript,report,fileHeaders(draft.raw).imports);
  const methods=portable || {};
  let adaProofs=portable ? report.stamps : generatedProofStamps(manuscript,report,null,null,methods);
  // The dialog sends the exact previous edition it showed, or null for a
  // separate history. Older clients still follow a draft's own history.
  const explicit = Object.hasOwn(data, 'continueFrom');
  const previous = optionalId(data.continueFrom);
  const target = previous ? `(SELECT ${series('p')} FROM publications p JOIN drafts orig ON orig.id=p.draft_id
    WHERE p.id=? AND orig.owner=d.owner AND p.id=${latestId})` :
    explicit ? 'd.id' : `COALESCE(${linkedSeries}, ${sourceSeries}, d.id)`;
  // Name modules with the exact edition numbers, then compare-and-swap
  // the chosen number AND history in the transaction that stores the ZIP.
  const candidate = `WITH target AS (
      SELECT d.id, ${linkedSeries} AS linked, ${target} AS family
      FROM drafts d WHERE d.id=? AND d.owner=? AND d.revision=?
    ), choice AS (
      SELECT t.id,t.family,
        COALESCE((SELECT COALESCE(q.next_edition,q.edition+1) FROM publications q
          WHERE ${series('q')}=t.family ORDER BY q.edition DESC LIMIT 1),1) AS number
      FROM target t
      WHERE t.family IS NOT NULL AND ${explicit && !previous ? 't.linked IS NULL' : '(t.linked IS NULL OR t.linked=t.family)'}
    )`;
  const binding=[...(previous?[previous]:[]),draftId,user.id,revision];
  const stale='This revision or version history is no longer available. Reopen the draft and review the latest edition.';
  const choice=await env.DB.prepare(candidate+' SELECT * FROM choice').bind(...binding).first();
  requireValue(choice,stale,409);
  const id=uid(), lineage=JSON.stringify(ancestors);
  if (choice.number>1 && adaProofs.length<report.theorems) {
    const prior=await env.DB.prepare(`SELECT p.id FROM publications p
      WHERE ${series('p')}=? AND p.manuscript_hash=? AND p.ancestors<>?
        AND json_extract(p.proof_stats,'$.stamps')=?
        AND p.ada_source_hash<>'' AND p.ada_source_hash=json_extract(p.proof_stats,'$.sourceHash')
        AND ${checkedEdition} LIMIT 1`)
      .bind(choice.family,hash,lineage,JSON.stringify(report.stamps)).first();
    if (prior) adaProofs=report.stamps;
  }
  const originHash=adaProofs.length && adaProofs.length===report.theorems ? report.sourceHash : '';
  const {archive,proofStats}=await editionFiles(env.DB,ancestors,{id,title,version:'v'+choice.number},
    data.python,report,{adaProofs,extensions:manuscript.extensions,extractions:manuscript.extractions},methods);
  const insert=env.DB.prepare(`${candidate}
    INSERT INTO publications (id, draft_id, revision, series_id, edition, author, title, raw, manuscript_hash,
      use_boolean, parents, ancestors, summary, published_at, proof_stats, ada_source_hash, structure_lines)
    SELECT ?, d.id, d.revision, t.family,t.number, ?, ?, d.raw, ?, 0, ?, ?, ?, ?, ?, ?, d.structure_lines
    FROM choice t JOIN drafts d ON d.id=t.id WHERE t.family=? AND t.number=?
      -- An edition may have been deleted since the import was validated.
      AND NOT EXISTS (SELECT 1 FROM json_each(?) a
        WHERE NOT EXISTS (SELECT 1 FROM publications parent WHERE parent.id=a.value))
    ON CONFLICT(draft_id, revision) DO NOTHING RETURNING ${publicationFields}, proof_stats`)
    .bind(...binding,id,user.username,title,hash,JSON.stringify(parents),lineage,
      abstract,timestamp(),proofStats,originHash,choice.family,choice.number,lineage);
  const [saved]=await env.DB.batch([insert,...archiveStatements(env.DB,id,archive)]);
  const row=saved.results[0];
  requireValue(row,stale,409);
  if (supportedKernels.includes(reportKernel(report))) {
    row.structureKernel=reportKernel(report);
    row.standardArchive=archive.digest;
    row.standardSource=report.sourceHash;
  }
  return json({publication:{...published(row),adaProofs,adaGenerated:!!originHash,deductions:archive.deductions,pythonReady:true}},201);
}

async function editionFiles(db, ancestors, edition, python, report, editionState, methods, preparedChain) {
  const chain=preparedChain ?? (ancestors.length ? (await db.prepare(`SELECT p.id,p.title,'v'||p.edition AS version
    FROM json_each(?) s JOIN publications p ON p.id=s.value ORDER BY s.key`)
    .bind(JSON.stringify(ancestors)).all()).results : []);
  requireValue(chain.length===ancestors.length,unverified,422);
  let archive;
  try {
    archive=await pythonArchive([...chain,edition],python,false,reportKernel(report));
    if (editionState.extractions?.length) {
      requireValue(archive.kernel==='65' && editionState.extractions.length===1 &&
        editionState.extractions[0]===ancestors.at(-1) &&
        replayParent(python.bodies.at(-1))===replayParent(python.bodies.at(-2)),unverified,422);
    }
  } catch {
    throw new Problem(422,'The Python files could not be prepared. Your changes are still private. Reload the editor and try again.');
  }
  // Internal edition state is written only by the Worker, independently
  // of the proof statistics supplied with a publish or update request.
  if (!editionState.extractions?.length && Object.hasOwn(editionState,'extractions')) {
    const {extractions,...rest}=editionState;
    editionState=rest;
  }
  const stats={...report,...countFormulators(python.bodies,archive.kernel),editionState};
  // Retain missing historical logs first. If a second copy of the source
  // logs does not fit, the reader already has them in the sealed file.
  const indexed=JSON.stringify({...stats,editionState:{...editionState,
    adaStrategies:{...methods,...editionState.adaStrategies}}});
  const proofStats=indexed.length<=95000 ? indexed : encodeProofReport(stats);
  requireValue(proofStats.length<=95000, 'This edition has too many proof references for the Lab.', 413);
  return {archive,proofStats};
}

// Optional observations must not crowd out a proof report.
function encodeProofReport(report) {
  const encoded=JSON.stringify(report);
  if (encoded.length<=95000 || !report.editionState?.adaStrategies) return encoded;
  const {adaStrategies,...editionState}=report.editionState;
  return JSON.stringify({...report,editionState});
}

// A legacy update may have dropped one credit or the entire search log.
// Limit inspection to four indexed predecessors and load at most one body.
// This runs only while updating an incomplete attribution, never on a list.
async function updateOrigins(db,target,oldStats) {
  const {adaProofs:stamps,adaStrategies:strategies}=await proofDetails(db,target,true);
  const sources=[{manuscript:target.manuscript,stamps,strategies,kernel:oldStats?.kernel??'53'}];
  if (target.edition<=1 || !oldStats?.theorems || Object.keys(strategies).length===oldStats.theorems)
    return sources;
  const prior=await db.prepare(`WITH recent AS MATERIALIZED (
      SELECT q.id FROM publications q WHERE ${series('q')}=? AND q.edition<?
      ORDER BY q.edition DESC LIMIT 4
    )
    SELECT p.raw,p.proof_stats FROM recent JOIN publications p ON p.id=recent.id
    WHERE p.use_boolean=? AND p.ada_source_hash<>''
      AND p.ada_source_hash=json_extract(p.proof_stats,'$.sourceHash') AND ${checkedEdition}
    ORDER BY (instr(p.raw,'"strategySeal"')>0) DESC, p.edition DESC LIMIT 1`)
    .bind(target.family,target.edition,target.use_boolean).first();
  if (!prior) return sources;
  prior.raw=await readSource(db,prior.raw);
  const stats=JSON.parse(prior.proof_stats);
  if (await digest(prior.raw)!==stats.sourceHash) return sources;
  try {
    const manuscript=await savedManuscript(prior.raw);
    const existing=new Set(oldStats.stamps);
    const approved=stats.stamps.filter(s=>existing.has(s));
    // The current submission still has to match each original claim,
    // proof and citation target. Do not copy a blanket publication flag.
    sources.push({manuscript,stamps:approved,kernel:stats.kernel??'53',strategies:proofStrategies(manuscript,stats,approved)});
  } catch { /* Unreadable historical metadata cannot block a new check. */ }
  return sources;
}

async function replaceEdition(db,user,draft,target,manuscript,report,title,abstract,python) {
  const {id,edition,family,ancestors}=target;
  const oldStats=JSON.parse(target.proof_stats);
  const portable=portableOrigins(manuscript,report,fileHeaders(draft.raw).imports);
  const retained={},methods=portable || {};
  const adaProofs=portable ? report.stamps :
    generatedProofStamps(manuscript,report,await updateOrigins(db,target,oldStats),retained,methods);
  const originHash=adaProofs.length && adaProofs.length===report.theorems ? report.sourceHash : '';
  const previousSources=oldStats?.editionState?.previousSources||[];
  const lineage=JSON.stringify(manuscript.ancestors);
  if (target.manuscript_hash!==manuscript.hash || ancestors!==lineage) {
    const prior=previousSources.find(s=>JSON.stringify(s.ancestors)===ancestors);
    if (!prior) previousSources.push({ancestors:target.manuscript.ancestors,hashes:[target.manuscript_hash]});
    else if (!prior.hashes.includes(target.manuscript_hash)) prior.hashes.push(target.manuscript_hash);
  }
  const updateId=uid();
  const {archive,proofStats}=await editionFiles(db,manuscript.ancestors,{id,title,version:'v'+edition},
    python,report,{adaProofs,extensions:manuscript.extensions,extractions:manuscript.extractions,
      previousSources,updateId,adaStrategies:retained},methods);

  // Compare against the actual revision and target in the write itself.
  // Preserve the series key even if a different draft supplies this edit.
  const replace=db.prepare(`${dependencies}, incoming AS (
      SELECT d.id, d.revision, d.raw, d.structure_lines, ${linkedSeries} AS linked
      FROM drafts d WHERE d.id=? AND d.owner=? AND d.revision=?
    )
    UPDATE publications AS p SET series_id=?,draft_id=incoming.id,revision=incoming.revision,
      title=?,summary=?,raw=incoming.raw,structure_lines=incoming.structure_lines,manuscript_hash=?,proof_stats=?,parents=?,ancestors=?
    FROM incoming
    WHERE p.id=? AND p.raw=? AND p.ancestors=? AND p.proof_stats IS ? AND p.id=${latestId}
      AND NOT EXISTS (SELECT 1 FROM deps LEFT JOIN publications a ON a.id=deps.id
                      WHERE deps.id=p.id OR a.id IS NULL)
      AND (incoming.linked IS NULL OR incoming.linked=?)
      AND EXISTS(SELECT 1 FROM drafts owner WHERE owner.id=p.draft_id AND owner.owner=?)
      AND COALESCE((SELECT revision FROM publication_covers WHERE publication_id=p.id),0)=?
      AND NOT EXISTS(SELECT 1 FROM publications other WHERE other.draft_id=incoming.id
        AND other.revision=incoming.revision AND other.id<>p.id)
    RETURNING id`).bind(lineage,draft.id,user.id,draft.revision,family,title,abstract,manuscript.hash,proofStats,
      JSON.stringify(manuscript.parents),lineage,id,target.storedRaw,ancestors,target.proof_stats,family,user.id,target.coverRevision);

  // Each dependent write is gated by this particular successful update.
  // In particular the origins trigger clears the old hash on raw changes.
  // A failed ZIP insert rolls back all changes, including context removal.
  const guard="id=? AND json_extract(proof_stats,'$.editionState.updateId')=?";
  const updated='SELECT id FROM publications WHERE '+guard;
  const statements=[replace,
    db.prepare('UPDATE publications SET ada_source_hash=? WHERE '+guard).bind(originHash,id,updateId),
    db.prepare(`DELETE FROM publication_contexts WHERE publication_id IN (${updated})`).bind(id,updateId),
    db.prepare(`DELETE FROM publication_python WHERE publication_id IN (${updated})`).bind(id,updateId)];
  if (target.draft_id!==draft.id) {
    statements.push(db.prepare(`UPDATE drafts SET source_publication_id=?
      WHERE id=? AND owner=? AND EXISTS(${updated})`).bind(id,target.draft_id,user.id,id,updateId));
  }
  const [saved]=await db.batch([...statements,...archiveStatements(db,id,archive,updateId)]);
  requireValue(saved.results.length,changedEdition,409);
  return publicationDetail(db,id);
}

async function deletePublication(request, db, user, id) {
  const {scope, ids} = await input(request);
  requireValue((scope==='version'||scope==='all') && Array.isArray(ids) && ids.includes(id) &&
    (scope==='all'||ids.length===1) && ids.every(key=>typeof key==='string' && /^[a-z0-9_-]{1,64}$/.test(key)) &&
    new Set(ids).size===ids.length, 'Confirm the exact versions to delete.');
  await rate(db, 'delete-publication', user.id, 30);

  // Materialize the exact history once, before any row or trigger can change
  // it. An author cannot delete a new version they never saw in the dialog.
  // Inheritance pins public IDs, including those of historical editions.
  const selection = `WITH requested AS (SELECT value AS id FROM json_each(?)),
    targets AS MATERIALIZED (
      SELECT pub.id,d.owner FROM publications anchor
      JOIN publications pub ON ${scope==='all' ? series('pub')+'='+series('anchor') : 'pub.id=anchor.id'}
      JOIN drafts d ON d.id=pub.draft_id WHERE anchor.id=?
    ), blockers AS (
      SELECT p.id,${displayTitle} AS title,p.edition FROM ${publicRows}
      WHERE p.id NOT IN (SELECT id FROM targets) AND (
        EXISTS (SELECT 1 FROM json_each(p.ancestors) WHERE value IN (SELECT id FROM targets)) OR
        EXISTS (SELECT 1 FROM json_each(p.parents) WHERE value IN (SELECT id FROM targets)))
    )`;
  const params=[JSON.stringify(ids),id];
  // Decide ownership, scope and all incoming references in the same write.
  // The ID set is either the full reviewed selection or empty.
  const {results}=await db.prepare(`${selection}
    DELETE FROM publications WHERE id IN (
      SELECT id FROM targets
      WHERE (SELECT count(*) FROM targets)=?
        AND NOT EXISTS (SELECT 1 FROM targets WHERE owner<>? OR id NOT IN (SELECT id FROM requested))
        AND NOT EXISTS (SELECT 1 FROM blockers)
    ) RETURNING id`).bind(...params,ids.length,user.id).all();
  if (results.length) return json({deleted:results.map(row=>row.id)});

  // Read only for diagnostics after a refused operation.
  const reason=await db.prepare(`${selection}
    SELECT (SELECT count(*) FROM targets WHERE owner=?) AS owned,
      (SELECT count(*) FROM targets) AS total,
      (SELECT title||' v'||edition FROM blockers LIMIT 1) AS blocker`).bind(...params,user.id).first();
  requireValue(reason.owned && reason.owned===reason.total, 'Publication not found.', 404);
  if (reason.blocker) throw new Problem(409,reason.blocker+' inherits a selected version. Nothing was deleted.');
  throw new Problem(409,'The version history changed. Review the versions again. Nothing was deleted.');
}

async function route(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
  const method = request.method, db = env.DB;
  requireValue(url.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
    'HTTPS is required.', 403);
  if (method !== 'GET') {
    requireValue(['POST','PUT','DELETE'].includes(method), 'Method not allowed.', 405);
    requireValue(request.headers.get('Origin') === url.origin, 'Use the ADA site to make changes.', 403);
    requireValue(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() === 'application/json',
      'Expected application/json.', 415);
  }
  const path = url.pathname;
  if (method === 'GET' && path === '/api/google/config') return googleChallenge(request, url, env);
  if (method === 'GET' && path === '/api/session') return json({ user: await signedIn(request, url, db) });
  const split = path.match(/^\/api\/publications\/([a-z0-9_-]{1,64})\/split(?:\/([a-z0-9-]{36})\/(next|check|commit|receipt))?$/);
  if (split) {
    const user=await signedIn(request,url,db);
    requireValue(user,'Sign in as the author to split this theory.',401);
    const {theorySplit}=await import('./theory-split.mjs');
    return theorySplit(request,env,url,user,split.slice(1),{
      input,json,rate,uid,timestamp,digest,manuscriptHash,requireValue,Problem,checkerVersions,workspaceBody,
      fileHeaders,effectiveCover,validateCover,safeMetadata,splitFile,savedManuscript,
      proofDetails,validatePublication,publicationProofs,editionFiles,draftStructure
    });
  }
  const library = path.match(/^\/api\/libraries(?:\/([a-z0-9_-]{1,64}))?$/);
  if (library) {
    return libraries(request, library[1], db, await signedIn(request, url, db),
      {input, json, rate, requireValue, uid, builtins, series});
  }
  if (path === '/api/milo') {
    return miloModel(request, db, await signedIn(request, url, db), {input, json, rate, requireValue, uid});
  }
  if (path === '/api/messages' || path.startsWith('/api/messages/')) {
    return messages(request, url, db, await signedIn(request, url, db), {input, json, rate, requireValue});
  }
  const python = path.match(/^\/api\/publications\/([a-z0-9_-]{1,64})\/python\.zip$/);
  if (python) {
    requireValue(method==='GET','Method not allowed.',405);
    return pythonDownload(db,python[1]);
  }
  const modules = path.match(/^\/api\/publications\/([a-z0-9_-]{1,64})\/python-imports$/);
  if (modules) {
    requireValue(method==='GET','Method not allowed.',405);
    return pythonImports(db,modules[1]);
  }
  const context = path.match(/^\/api\/contexts(?:\/([a-z0-9_-]{1,64}))?$/);
  if (context) {
    requireValue(method==='GET', 'Method not allowed.', 405);
    return publicationContext(db, url, context[1]);
  }
  if (method === 'POST') {
    const review=path.match(/^\/api\/publications\/([a-z0-9_-]{1,64})\/update-options$/);
    if (review) {
      const user=await signedIn(request,url,db);
      requireValue(user,'Sign in to access your workspace.',401);
      return updateOptions(request,url,env,review[1],user);
    }
    if (path === '/api/publication-options') {
      const user = await signedIn(request, url, db);
      requireValue(user, 'Sign in to access your workspace.', 401);
      return publicationOptions(request, db, user);
    }
    if (path === '/api/google') return googleSignIn(request, url, env);
    if (path === '/api/register' || path === '/api/login') {
      return authenticate(request, url, db, path === '/api/register');
    }
    if (path === '/api/logout') {
      const key = await sessionKey(request, url);
      if (key) await db.prepare('DELETE FROM sessions WHERE digest=?').bind(key).run();
      return json({ user: null }, 200, { 'Set-Cookie': cookie(url, '', 0) });
    }
  }
  const confirmations=path.match(/^\/api\/drafts\/([a-z0-9_-]{1,64})\/confirmations$/);
  if (confirmations) {
    requireValue(method==='GET'||method==='PUT','Method not allowed.',405);
    const user=await signedIn(request,url,db);
    requireValue(user,'Sign in to access your workspace.',401);
    return draftConfirmations(request,url,db,user,confirmations[1]);
  }
  const structure=path.match(/^\/api\/drafts\/([a-z0-9_-]{1,64})\/structure$/);
  if (structure) {
    requireValue(method==='PUT','Method not allowed.',405);
    const user=await signedIn(request,url,db);
    requireValue(user,'Sign in to access your workspace.',401);
    return finishStructure(request,db,user,structure[1]);
  }
  const cover = path.match(/^\/api\/(publications|drafts)\/([a-z0-9_-]{1,64})\/cover$/);
  if (cover) {
    const draft = cover[1] === 'drafts';
    requireValue(method === (draft ? 'GET' : 'PUT'), 'Method not allowed.', 405);
    const user = await signedIn(request, url, db);
    requireValue(user, 'Sign in to access your publication cover.', 401);
    return draft ? publishedCoverForDraft(db, cover[2], user) : updateCover(request, db, cover[2], user);
  }
  const match = path.match(/^\/api\/(publications|drafts)(?:\/([a-z0-9_-]{1,64}))?$/);
  requireValue(match, 'Endpoint not found.', 404);
  const [, kind, id] = match;
  if (kind === 'publications' && method === 'GET') return catalogue(env, url, id);
  const user = await signedIn(request, url, db);
  requireValue(user, 'Sign in to access your workspace.', 401);
  if (kind === 'publications' && method === 'DELETE' && id) return deletePublication(request, db, user, id);
  if (kind === 'publications' && method === 'POST' && !id) return publish(request, url, env, user);
  if (kind === 'publications' && method === 'PUT' && id) return publish(request,url,env,user,id);
  if (kind === 'drafts') {
    if (method === 'GET' && !id) {
      const rows = await db.prepare(`SELECT ${draftFields}, substr(structure_lines,1,1) AS structure, substr(structure_lines,-32) AS standardCode FROM drafts WHERE owner=? ORDER BY updated_at DESC`)
        .bind(user.id).all();
      return json({ drafts: rows.results.map(({standardCode,...row})=>({...row,...specialisationFlags(standardCode)})) });
    }
    if (method === 'GET') {
      // Recovery reads are owner-only. An exact draft/revision receipt
      // distinguishes a lost response from an uncommitted publication.
      if (url.searchParams.has('receipt')) {
        const revision=Number(url.searchParams.get('receipt'));
        requireValue(Number.isSafeInteger(revision) && revision>0,'Invalid draft revision.');
        const row=await db.prepare(`SELECT ${displayFields}, p.proof_stats FROM ${publicRows}
          JOIN drafts d ON d.id=p.draft_id WHERE d.owner=? AND d.id=? AND p.revision=?`)
          .bind(user.id,id,revision).first();
        return json({publication:row ? published(row) : null});
      }
      const draft=await ownedDraft(db,user,id);
      if (url.searchParams.get('snapshot')==='1') {
        const used=await db.prepare('SELECT 1 FROM publications WHERE draft_id=? AND revision=?')
          .bind(id,draft.revision).first();
        return json({draft,published:!!used,checkerVersions});
      }
      const row=await exactDraftEdition(db,user,draft);
      const details=row ? await proofDetails(db,row) : {adaProofs:[],adaStrategies:{}};
      return json({draft,publishedOrigins:!!row?.adaGenerated,publishedId:row?.id,...details});
    }
    if ((method === 'POST' && !id) || (method === 'PUT' && id)) return save(request, db, user, id, url.searchParams.get('autosave')==='1');
  }
  throw new Problem(405, 'Method not allowed.');
}
export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (error) {
      if (error instanceof Problem) return json({ error: error.message }, error.status);
      // Never expose tokens, raw manuscripts, SQL, or secrets in API errors.
      console.error('ADA API failure', error.name);
      return json({ error: 'The Lab is temporarily unavailable. Try again shortly.' }, 500);
    }
  }
};
