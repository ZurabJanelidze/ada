// A saved source is either inline text or a reference to immutable gzip
// blocks. Never interpret client input as a reference, even if a manuscript
// consists of a literal copy of a valid key. Resolve stored values only once.
const inlineBytes = 1_800_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true});
const marker = /^@ada-source:[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}:([1-9]\d*):([a-f0-9]{64})(?::"strategySeal")?$/;
export function sourceInfo(stored) {
  if (!stored?.startsWith('@ada-source:')) return null;
  const match = marker.exec(stored);
  return match && {parts:Number(match[1]), hash:match[2]};
}

async function sha256(bytes) {
  const hash = await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash), b=>b.toString(16).padStart(2,'0')).join('');
}

async function transform(bytes, stream) {
  const body = new Response(bytes).body.pipeThrough(stream);
  return new Uint8Array(await new Response(body).arrayBuffer());
}

export async function encodeSource(raw) {
  const bytes = encoder.encode(raw);
  if (bytes.length <= inlineBytes && !sourceInfo(raw)) return {stored:raw, parts:[]};
  // Each part is valid UTF-8 and independently readable. Even incompressible
  // data fits comfortably in a D1 row after base64 encoding.
  const parts = [];
  let offset = 0;
  while (offset < bytes.length) {
    let end = Math.min(offset + 1_000_000, bytes.length);
    while ((bytes[end] & 0xc0) === 0x80) end--;
    const gzip = await transform(bytes.subarray(offset,end), new CompressionStream('gzip'));
    let binary = '';
    for (let i=0; i<gzip.length; i+=12000)
      binary += String.fromCharCode(...gzip.subarray(i,i+12000));
    parts.push(btoa(binary));
    offset = end;
  }
  // Historical proof-origin queries can look for a sealed log without
  // reading every predecessor. The log itself is validated after expansion.
  const flag = raw.includes('"strategySeal"') ? ':"strategySeal"' : '';
  const stored = '@ada-source:'+crypto.randomUUID()+':'+parts.length+':'+await sha256(bytes)+flag;
  return {stored, parts};
}

// One D1 transaction covers the conditional draft write and every block.
// A stale revision cannot attach blocks to another writer's saved draft.
export async function writeSource(db, statement, draftId, {stored,parts}) {
  if (!parts.length) return statement.first();
  const insert = db.prepare(`INSERT INTO workspace_source_parts(source,part,data)
    SELECT raw,?,? FROM drafts WHERE id=? AND raw=? RETURNING part`);
  const [saved,...blocks] = await db.batch([statement,
    ...parts.map((data,i)=>insert.bind(i,data,draftId,stored))]);
  const row = saved.results[0];
  if (row && (blocks.length!==parts.length || blocks.some((b,i)=>b.results[0]?.part!==i)))
    throw Error('Incomplete manuscript write.');
  return row;
}

export async function readSource(db, stored) {
  const info = sourceInfo(stored);
  if (!info) return stored;
  const parts = [];
  const select = db.prepare(`SELECT part,data FROM workspace_source_parts
    WHERE source=? AND part>=? ORDER BY part LIMIT 6`);
  while (parts.length < info.parts) {
    const {results} = await select.bind(stored,parts.length).all();
    if (!results.length) throw Error('Missing manuscript blocks.');
    for (const {part,data} of results) {
      if (part!==parts.length || part>=info.parts) throw Error('Invalid manuscript sequence.');
      const binary = atob(data);
      const gzip = new Uint8Array(binary.length);
      for (let i=0; i<binary.length; i++) gzip[i]=binary.charCodeAt(i);
      const bytes = await transform(gzip,new DecompressionStream('gzip'));
      parts.push(decoder.decode(bytes));
    }
  }
  const raw = parts.join('');
  if (await sha256(encoder.encode(raw))!==info.hash) throw Error('Invalid manuscript digest.');
  return raw;
}
