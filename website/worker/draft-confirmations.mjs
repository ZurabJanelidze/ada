// Private cache of strict results reported by the owner's editor. The Worker
// checks the saved commands, references and data formats. It never executes
// fragments, verifies mathematics or turns a cache entry into a public report.
import {draftProofCommands} from './declarations.mjs';
import {validateReplay} from './replay.mjs';
import {encodeSource, readSource} from './workspace-source.mjs';

const fields=(o,keys)=>o && typeof o==='object' && !Array.isArray(o) &&
  Object.keys(o).every(k=>keys.includes(k));
const array=(v,n)=>Array.isArray(v) && v.length===n;
const text=v=>typeof v==='string' && !/[\0\ud800-\udfff]/u.test(v);
const hash=v=>typeof v==='string' && /^[a-f0-9]{64}$/.test(v);
const strings=v=>Array.isArray(v) && v.every(text);
const positions=v=>Array.isArray(v) && v.every(i=>Number.isSafeInteger(i) && i>0);
const substitution=v=>text(v) || (fields(v,['parameters','body']) && strings(v.parameters) && text(v.body));
const application=op=>text(op[1]) && Array.isArray(op[2]) && op[2].every(substitution) && strings(op[3]);
const restate=op=>array(op,2) && op[0]==='restate' && text(op[1]);

// Mirror the editor's saved operations, including nested arguments and the
// simultaneous steps retained in its interactive (non-publication) recipe.
function validSteps(steps, rewrite, depth=0) {
  if (!Array.isArray(steps) || !steps.length || depth>64) return false;
  return steps.every(op=>{
    if (!Array.isArray(op)) return false;
    switch (op[0]) {
      case 'choice': return !depth && steps.length===1 && op.length===1;
      case 'argument': return op.length===3 && (op[2]===null || text(op[2])) &&
        validSteps(op[1],rewrite,depth+1);
      case 'restate': return restate(op);
      case 'assume': return depth && op.length===2 && text(op[1]);
      case 'introduce': return op.length===4 && text(op[1]) && strings(op[2]) && text(op[3]);
      case 'apply': return (op.length===4 || op.length===5 && op[4]==='conditional') && application(op);
      case 'rewrite': return rewrite && op.length===3 && positions(op[2]) && Array.isArray(op[1]) &&
        op[1].length && op[1].every(s=>restate(s) || (array(s,5) && s[0]==='apply' &&
          application(s) && !s[3].length && positions(s[4])));
      default: return false;
    }
  });
}

const rowFields=['kind','status','value','provedBy','proofOrigin','uses','provedDefinition',
  'namingClaim','targetValue','checkedSteps','publicationSteps','inheritedUses'];
const kinds=new Set(['theorem','introduce','conclude','proof','qed','prooflink','notation',
  'assume','axiom','definition','prove','compute','inference','goal','conjecture','argument']);
const address=/^(?:[A-Za-z_]\w*\.)?\d+(?:\.\d+)*$/;
function validRow(row,kernel) {
  if (!fields(row,rowFields) || !kinds.has(row.kind) || !text(row.value)) return false;
  if (row.status!=='ok' && !(row.status==='note' && ['goal','conjecture'].includes(row.kind))) return false;
  for (const k of ['provedBy','proofOrigin']) if (k in row &&
      !(text(row[k]) && (k==='proofOrigin' && row[k]==='' || row[k].startsWith('@') && address.test(row[k].slice(1)))))
    return false;
  return (!('targetValue' in row) || text(row.targetValue)) &&
    (!('namingClaim' in row) || typeof row.namingClaim==='boolean') &&
    (!('provedDefinition' in row) || text(row.provedDefinition) && address.test(row.provedDefinition)) &&
    (!('uses' in row) || strings(row.uses)) &&
    (!('inheritedUses' in row) || strings(row.inheritedUses) && row.inheritedUses.every(n=>address.test(n))) &&
    (!('checkedSteps' in row) || validSteps(row.checkedSteps,['60','61','62','63','64','65'].includes(kernel))) &&
    (!('publicationSteps' in row) || validSteps(row.publicationSteps,false));
}

// Check the fragment as one closed module in the existing publisher grammar.
// All theory roots serve the same role for a single local proof. Normalize
// only the generated owner names, leaving Python string literals intact.
function validCode(code,kernel) {
  if (!strings(code) || !code.some(s=>s.trim())) return false;
  const fragment=code.join('\n');
  if (/^(?:#|theor(?:y(?:_\d+)?|ies) = |imported_)/m.test(fragment)) return false;
  const local=fragment.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\btheory_\d+\b/g,
    word=>word.startsWith('theory_')?'theory':word);
  validateReplay("theory = ada.argument(theme='theory', auto_declare=True)\n"+local+'\ntheories = (theory,)',0,true,kernel);
  return true;
}

function matchEntries({body,imports,displays,boolean}, entries, kernel) {
  if (boolean) return false;
  const {units,localReferences}=draftProofCommands(body,imports,displays,kernel);
  const byNumber=new Map(),keys=new Set(),heads=new Set();
  for (const [i,u] of units.entries()) for (const [j,[n]] of u.commands.entries()) {
    if (byNumber.has(n)) return false;
    byNumber.set(n,[i,j]);
  }
  // Match the editor's formal bindings, including implicit dependencies.
  function normalized(i,j) {
    return localReferences(units[i].commands[j][1],n=>{
      const pos=byNumber.get(n);
      return pos?'@'+(pos[0]===i?'self':'other')+'.'+pos[1]:'@?'+n;
    });
  }
  for (const entry of entries) {
    if (!array(entry,2)) return false;
    const [key,value]=entry;
    if (!hash(key) || keys.has(key) || !fields(value,['receipt','uses','parents'])) return false;
    keys.add(key);
    const {receipt,uses,parents}=value;
    if (!fields(receipt,['commands','rows','code']) || !Array.isArray(uses) ||
        !(parents===null || hash(parents))) return false;
    const {commands,rows,code}=receipt;
    if (!Array.isArray(commands) || !commands.length || !array(commands[0],2) ||
        !array(rows,commands.length) || !array(code,commands.length)) return false;
    const [index,part]=byNumber.get(commands[0][0])||[],unit=units[index];
    if (!unit?.claim || part!==0 || heads.has(index) || unit.commands.length!==commands.length) return false;
    heads.add(index);
    const dependencies=new Set();
    const add=n=>{
      if (byNumber.get(n)?.[0]!==index) dependencies.add(n);
      return '@'+n;
    };
    for (const [j,[n,line]] of unit.commands.entries()) {
      const row=rows[j],item=commands[j];
      if (!array(item,2) || item[0]!==n || item[1]!==line || !validRow(row,kernel)) return false;
      localReferences(line,add);
      for (const ref of row.uses||[]) add(ref);
      for (const ref of [row.provedBy,row.proofOrigin]) if (/^@\d/.test(ref)) add(ref.slice(1));
    }
    if (!['theorem','introduce','conclude'].includes(rows[0].kind) || !rows[0].value ||
        uses.length!==dependencies.size || !validCode(code,kernel)) return false;
    if (parents===null && (!rows.some(r=>Array.isArray(r.inheritedUses)) ||
        rows.some(r=>r.inheritedUses?.length) || commands.some(([,s])=>/[$]|@[A-Za-z_]\w*\./.test(s)))) return false;
    for (const use of uses) {
      if (!array(use,2) || !dependencies.delete(use[0]) || !array(use[1],4)) return false;
      const [i,j,statement,part]=use[1],pos=byNumber.get(use[0]);
      if (!pos || i!==pos[0] || j!==pos[1] || i>=index || statement!==normalized(i,0) ||
          part!==(j?normalized(i,j):null)) return false;
    }
  }
  return true;
}

export function validConfirmations(data,manuscript) {
  try {
    return fields(data,['revision','sourceHash','kernel','version','format','entries']) && data.format===1 &&
      Array.isArray(data.entries) && (!data.entries.length || matchEntries(manuscript,data.entries,data.kernel));
  } catch {
    // Unsupported saved syntax, invalid replay grammar or malformed input.
    return false;
  }
}

// The metadata and all compressed blocks are replaced in one transaction.
// A stale writer can neither replace a newer save nor leave orphaned parts.
export async function writeConfirmations(db,owner,header,entries,digest) {
  const {id,kernel,revision,sourceHash,version}=header;
  const serialized=JSON.stringify({owner,...header,entries});
  const checksum=await digest(serialized);
  const {stored,parts}=await encodeSource(serialized);
  const update=db.prepare(`INSERT INTO draft_confirmations
    (draft_id,kernel,revision,source_hash,version,checksum,payload)
    SELECT id,?,revision,?,?,?,? FROM drafts WHERE id=? AND owner=? AND revision=?
    ON CONFLICT(draft_id,kernel) DO UPDATE SET revision=excluded.revision,
      source_hash=excluded.source_hash,version=excluded.version,checksum=excluded.checksum,
      payload=excluded.payload RETURNING revision`).bind(kernel,sourceHash,version,checksum,stored,id,owner,revision);
  const block=db.prepare(`INSERT INTO workspace_source_parts(source,part,data)
    SELECT payload,?,? FROM draft_confirmations WHERE draft_id=? AND kernel=? AND payload=?
    RETURNING part`);
  const [saved,...blocks]=await db.batch([update,...parts.map((s,i)=>block.bind(i,s,id,kernel,stored))]);
  return saved.results[0]?.revision===revision && blocks.length===parts.length &&
    blocks.every((b,i)=>b.results[0]?.part===i);
}

export async function readConfirmations(db,owner,header,digest) {
  const {id,kernel,revision,sourceHash,version}=header;
  const row=await db.prepare(`SELECT payload,checksum FROM draft_confirmations
    WHERE draft_id=? AND kernel=? AND revision=? AND source_hash=? AND version=?`)
    .bind(id,kernel,revision,sourceHash,version).first();
  if (!row) return [];
  try {
    const serialized=await readSource(db,row.payload);
    if (row.checksum!==await digest(serialized)) return [];
    const data=JSON.parse(serialized);
    if (data.owner!==owner || Object.keys(header).some(k=>header[k]!==data[k])) return [];
    return data.entries;
  } catch {
    // A concurrent replacement may have reclaimed these blocks. A cache
    // miss lets the editor continue checking proofs in the usual way.
    return [];
  }
}
