import {checkerVersion, supportedKernels} from './checker-versions.mjs';
import {localOriginKeys, publicationProofKeys, proofFingerprint} from './declarations.mjs';
import {readStrategies} from './strategy-validation.mjs';

// A checker upgrade does not change who generated the published deductions.
// Display credit only for a completed report from the saved edition. Writes
// that require the current checker continue to use checkedEdition below.
export const completedProofReport = `((json_extract(p.proof_stats,'$.provenance')='publisher'
        AND coalesce(json_type(p.proof_stats,'$.complete'),'true')='true')
       OR (json_extract(p.proof_stats,'$.provenance')='library'
           AND json_type(p.proof_stats,'$.complete')='true'))
  AND json_type(p.proof_stats,'$.theorems')='integer'
  AND json_extract(p.proof_stats,'$.theorems')>=0
  AND json_type(p.proof_stats,'$.confirmed')='integer'
  AND json_extract(p.proof_stats,'$.theorems')=json_extract(p.proof_stats,'$.confirmed')
  AND json_array_length(p.proof_stats,'$.stamps')=json_extract(p.proof_stats,'$.confirmed')`;
// A verified manuscript with zero theorems may have structural properties,
// but no authorship credit for generated proofs.
const completedEdition = `${completedProofReport} AND json_extract(p.proof_stats,'$.theorems')>0`;
// Only untagged legacy reports may omit the version of ada.py.
const checkedKernels = supportedKernels.map(kernel => {
  const legacy = kernel==='53' ? "json_type(p.proof_stats,'$.kernel') IS NULL OR " : '';
  return `((${legacy}json_extract(p.proof_stats,'$.kernel')='${kernel}')
    AND json_extract(p.proof_stats,'$.version')='${checkerVersion(kernel)}')`;
});
export const checkedEdition = `(${checkedKernels.join(' OR ')}) AND ${completedEdition}`;
const recordedEdition = `json_type(p.proof_stats,'$.version')='text'
  AND length(json_extract(p.proof_stats,'$.version'))=64
  AND json_extract(p.proof_stats,'$.version') NOT GLOB '*[^0-9a-f]*'
  AND ${completedEdition}`;

// Old editors sometimes discarded records when a named inherited citation
// moved. The manuscript hash covers all local statements and proofs. Only
// compare checked copies from this series with the same ordered inventory.
function originQueries(eligible) {
  const earlierProofs = `prior.manuscript_hash=p.manuscript_hash
  AND COALESCE(prior.series_id,prior.draft_id)=COALESCE(p.series_id,p.draft_id)
  AND prior.edition<p.edition AND prior.use_boolean=p.use_boolean
  AND prior.ada_source_hash<>'' AND prior.ada_source_hash=json_extract(prior.proof_stats,'$.sourceHash')
  AND json_extract(prior.proof_stats,'$.stamps')=json_extract(p.proof_stats,'$.stamps')
  AND ${eligible.replaceAll('p.proof_stats','prior.proof_stats')}`;
  const generatedField = `CASE WHEN ${eligible} AND (
    (p.ada_source_hash<>'' AND p.ada_source_hash=json_extract(p.proof_stats,'$.sourceHash'))
    OR EXISTS (SELECT 1 FROM publications prior WHERE ${earlierProofs}
      AND prior.ancestors<>p.ancestors)
  ) THEN 1 ELSE 0 END AS adaGenerated`;
  return {earlierProofs,generatedField};
}
export const {earlierProofs,generatedField}=originQueries(recordedEdition);
export const currentOrigins=originQueries(checkedEdition);

// Shared with the browser's optional reader for legacy proof records.
export function completeOriginReport(report) {
  const complete=report?.provenance==='publisher'
    ? report.complete===undefined || report.complete===true
    : report?.provenance==='library' && report.complete===true;
  return complete && typeof report.version==='string' && /^[0-9a-f]{64}$/.test(report.version) &&
    Number.isSafeInteger(report.theorems) && report.theorems>0 && report.confirmed===report.theorems &&
    Array.isArray(report.stamps) && report.stamps.length===report.theorems &&
    report.stamps.every(s=>typeof s==='string' && /^\d+(?:\.\d+)+$/.test(s)) &&
    new Set(report.stamps).size===report.theorems;
}

// Metadata marks local proof units only. A partial record must not turn
// unmarked, handwritten proofs into generated ones. A stale unit key affects
// that unit alone, while broken seals invalidate the entire record.
function recordedUnits(proofs, plan, draft=false) {
  if (!proofs) return new Set();
  const {context,keys,codes,edges,seal,generated,originSeal}=proofs;
  if (!Array.isArray(keys) || typeof codes!=='string' ||
      keys.length!==codes.length || !Array.isArray(edges) ||
      !edges.every(row=>Array.isArray(row) && row.length>1 &&
        row.every(i=>Number.isInteger(i) && i>=0 && i<keys.length)) ||
      seal!==proofFingerprint([context,keys,codes,edges])) return new Set();
  const explicit=Object.hasOwn(proofs,'generated') || Object.hasOwn(proofs,'originSeal');
  if (explicit && (typeof generated!=='string' || generated.length!==keys.length ||
      !/^[-01]+$/.test(generated) || originSeal!==proofFingerprint([seal,generated]) ||
      !keys.every((_,i)=>(codes[i]==='-')===(generated[i]==='-')))) return new Set();

  const states=Array(keys.length).fill('');
  for (const {unit} of plan.claims) {
    if (context===plan.context && keys[unit]===plan.keys[unit] &&
        (codes[unit]==='c' || draft && explicit && (codes[unit]==='u' || codes[unit]==='r'))) states[unit]='confirmed';
  }
  const result=new Set();
  if (explicit) {
    for (const {unit} of plan.claims) {
      if (states[unit] && generated[unit]==='1') result.add(unit);
    }
    // A new edition of a parent, comments or another proof can shift the
    // physical references. The editor also seals the actual proof commands.
    const {originProofs,originProofSeal}=proofs;
    if (!draft && Array.isArray(originProofs) && originProofs.length<=keys.length &&
        originProofSeal===proofFingerprint([originSeal,originProofs])) {
      const moved=keys.length!==plan.keys.length,byClaim=new Map();
      if (moved) for (const {unit} of plan.claims) {
        const key=plan.claimKeys[unit];
        byClaim.set(key,byClaim.has(key)?null:unit);
      }
      for (const row of originProofs) {
        if (!Array.isArray(row) || row.length!==3) continue;
        const [old,proof,claim]=row;
        if (!Number.isInteger(old) || codes[old]!=='c' || generated[old]!=='1') continue;
        const unit=moved?byClaim.get(claim):old;
        if (unit!=null && plan.claimKeys[unit]===claim && plan.identities[unit]===proof) result.add(unit);
      }
    }
  } else {
    // Earlier editors saved a strategy only after a whole-proof search.
    const view={states};
    readStrategies(view,proofs);
    for (const unit of view.strategies?.keys()||[]) result.add(unit);
  }
  return result;
}

function originPlan({body,imports,displays,boolean},kernel) {
  try {
    return boolean ? null : publicationProofKeys(body,imports,displays,true,kernel);
  } catch {
    // Compact legacy proofs and unreadable optional records carry no credit.
    return null;
  }
}

function publishedPlan(manuscript,report) {
  if (!manuscript || !report?.theorems || report.complete===false ||
      report.theorems!==report.confirmed || !Array.isArray(report.stamps) ||
      report.stamps.length!==report.theorems || new Set(report.stamps).size!==report.theorems) return null;
  const plan=originPlan(manuscript,report.kernel??'53');
  return plan && plan.claims.length===report.theorems &&
    plan.claims.every(({stamp},i)=>stamp===report.stamps[i]) ? plan : null;
}

// Return only the validated strategy tree for the particular checked claim.
// A strategy record does not confer authorship or a proof verdict.
export function proofStrategies(manuscript,report,stamps,plan=publishedPlan(manuscript,report),matchedDraft=false) {
  if (!plan || !stamps?.length) return {};
  const record=manuscript.proofs;
  return strategyRecords(record?.context===plan.context ? record : null,stamps,plan,matchedDraft);
}

// A strategy record requires either the full context or a separately
// validated portable submission. Check its command keys in both cases.
function strategyRecords(record,stamps,plan,matchedDraft=false) {
  const result={};
  const generated=new Set(stamps);
  const view={states:Array(plan.keys.length).fill('')};
  if (record?.strategies &&
      Array.isArray(record.keys) && record.seal===proofFingerprint([record.context,record.keys,record.codes,record.edges])) {
    for (const {unit,stamp} of plan.claims) {
      const code=record.codes?.[unit];
      // A private record in review may describe deductions already checked
      // in public. Only the exact matched stamps are eligible for this log.
      if (generated.has(stamp) && record.keys[unit]===plan.keys[unit] &&
          (code==='c' || matchedDraft && (code==='u' || code==='r')))
        view.states[unit]='confirmed';
    }
    readStrategies(view,record);
  }
  for (const {unit,stamp,naming} of plan.claims) {
    if (!generated.has(stamp)) continue;
    const item=view.strategies?.get(unit);
    if (item) result[stamp]=item;
    else if (naming) result[stamp]={automatic:'naming'};
  }
  return result;
}

// The caller pairs local claims by their published stamp. A named citation
// can follow its target to a new number in another inherited edition. In
// that case require identical written rows, including the citation itself.
function sameProof(plan,unit,other,otherUnit) {
  if (otherUnit==null || !plan.identities[unit] || !other.identities[otherUnit] ||
      plan.claimKeys[unit]!==other.claimKeys[otherUnit] ||
      plan.targets[unit]!==other.targets[otherUnit]) return false;
  return plan.identities[unit]===other.identities[otherUnit] ||
    (plan.context!==other.context && plan.written[unit]===other.written[otherUnit]);
}

// An explicit record can credit only units marked '1'. Older records
// without flags may still carry a valid whole-proof search strategy.
function mayHaveCredit(proofs) {
  return !!proofs && (typeof proofs.generated!=='string' || proofs.generated.includes('1'));
}

// The caller has already verified the report against the stored source.
// For an Update, compare approved local proofs in descending order of
// recency. The submission takes precedence over any recovered observation.
export function generatedProofStamps(manuscript, report, previous, retained, methods) {
  const history=Array.isArray(previous)?previous:previous?[previous]:[];
  if (!mayHaveCredit(manuscript?.proofs) && !history.some(source=>source.stamps?.length)) return [];
  const plan=publishedPlan(manuscript,report);
  if (!plan) return [];
  const recorded=recordedUnits(manuscript.proofs,plan);
  const current=(retained || methods) && proofStrategies(manuscript,report,report.stamps,plan);
  if (history.length) {
    const index=new Map(plan.claims.map(({unit,stamp})=>[stamp,unit]));
    for (const source of history) {
      const eligible=new Set(source.stamps);
      const missing=stamp=>retained && !current[stamp]?.strategy && !retained[stamp] &&
        source.strategies?.[stamp]?.strategy;
      if (![...eligible].some(s=>index.has(s) && (!recorded.has(index.get(s)) || missing(s)))) continue;
      const old=originPlan(source.manuscript,source.kernel);
      if (!old) continue;
      for (const {unit:other,stamp} of old.claims) {
        const unit=index.get(stamp);
        if (unit==null || !eligible.has(stamp) || !sameProof(plan,unit,old,other)) continue;
        recorded.add(unit);
        if (missing(stamp)) retained[stamp]=source.strategies[stamp];
      }
    }
  }
  const stamps=plan.claims.filter(({unit})=>plan.identities[unit] && recorded.has(unit)).map(({stamp})=>stamp);
  // Reuse the validated publication plan. A reader must never need to
  // rebuild this plan or decompress a whole dependency graph on the server.
  if (methods) for (const stamp of stamps) if (current[stamp]) methods[stamp]=current[stamp];
  return stamps;
}

// A complete portable submission can establish every local proof without
// interpreting the private proof paragraphs of all its ancestors. This path
// is deliberately stricter than recovering individual credits from history.
// In particular the import seal alone cannot authorize even one proof.
export function portableOrigins(manuscript,report,header) {
  const record=manuscript.proofs;
  if (!header || !completeOriginReport(report) || typeof record?.context!=='string' ||
      typeof record.generated!=='string' || !Array.isArray(record.keys) ||
      !record.importSeal || !Array.isArray(record.originProofs) ||
      record.originProofs.length<report.theorems ||
      record.importSeal!==proofFingerprint(['ADA53.1/imports',header,record.seal])) return;
  try {
    const plan=localOriginKeys(manuscript.body,manuscript.imports,manuscript.displays,report?.kernel??'53');
    if (plan.claims.length!==report.theorems || plan.keys.length!==record.keys?.length ||
        !plan.keys.every((key,i)=>key===record.keys[i])) return;
    // Its null context forces recordedUnits to take the portable branch:
    // match both the normalized proof identity and claim for each stamp.
    const units=recordedUnits(record,plan);
    if (!plan.claims.every(({stamp,unit},i)=>stamp===report.stamps[i] &&
        plan.identities[unit] && units.has(unit))) return;
    // The import snapshot and every local command just matched. Reuse the
    // normal strategy validation, including its seal and tree constraints.
    const methods=strategyRecords(record,report.stamps,plan);
    if (report.stamps.every(stamp=>methods[stamp])) return methods;
  } catch { /* Fall back to the complete plan and historical records. */ }
}

// A private save may add credit to already published deductions. Compare
// both sides independently. Only public stamps and their validated search
// records may be used. No draft text, unvalidated fields or verdicts travel.
export function matchingDraftProofStamps(manuscript, report, draft, methods) {
  if (!mayHaveCredit(draft?.proofs)) return [];
  const candidate=originPlan(draft,report?.kernel??'53');
  if (!candidate) return [];
  const recorded=recordedUnits(draft.proofs,candidate,true);
  if (!recorded.size) return [];
  const plan=publishedPlan(manuscript,report);
  if (!plan) return [];
  const index=new Map(candidate.claims.map(({unit,stamp})=>[stamp,unit]));
  const stamps=plan.claims.filter(({unit,stamp})=>{
    const other=index.get(stamp);
    return recorded.has(other) && sameProof(plan,unit,candidate,other);
  }).map(({stamp})=>stamp);
  if (methods) Object.assign(methods,proofStrategies(draft,null,stamps,candidate,true));
  return stamps;
}

export function entirelyGenerated(manuscript, report, previous) {
  return report?.theorems>0 && generatedProofStamps(manuscript,report,previous).length===report.theorems;
}
