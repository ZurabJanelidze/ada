import {stripVTControlCharacters} from 'node:util';

// Never include raw Wrangler diagnostics. Even JSON errors can contain SQL,
// signed URLs, private file paths or a fragment of a manuscript.
const reasons=[
  [/no such table:\s*(?:main\.)?workspace_(?:unlimited|source_parts)\b/i,
    'Large manuscript storage is missing. Apply migration 0017 with deploy.sh --migrate.'],
  [/no such (?:table|column)|has no column named/i,'The database schema is incomplete. Check pending migrations.'],
  [/authentication error|not authenticated|not logged in|permission denied|unauthorized|forbidden|\[code:\s*10000\]/i,
    'Check the Cloudflare login and D1 permissions.'],
  [/fetch failed|failed to fetch|ENOTFOUND|EAI_AGAIN|ECONN|EHOSTUNREACH|network error|socket hang up/i,
    'Could not reach Cloudflare. Check the network connection.',true],
  [/timed? ?out|too many requests|rate limit|overloaded|SQLITE_BUSY|database is (?:busy|locked)|service unavailable/i,
    'The request timed out or D1 is busy. Check the stored edition before retrying.',true],
  [/too (?:large|long|big)|size limit|too many SQL variables|SQLITE_TOOBIG|ENOBUFS/i,
    'A query, row or response exceeded a size limit.'],
  [/CHECK constraint failed:\s*ok\s*=\s*1\b/i,
    'A publication safeguard failed. Check for changed drafts, editions or permissions.'],
  [/constraint failed|SQLITE_CONSTRAINT/i,'A database constraint failed. Check for conflicting editions or references.'],
  [/malformed JSON/i,'D1 encountered invalid JSON in a stored record.'],
  [/syntax error|no such function|SQLITE_ERROR/i,'D1 rejected the SQL statement.'],
  [/could not be uploaded|did not upload successfully/i,'The transfer of the database file failed.']
];

class ReceiptError extends Error {
  constructor(message,retryable=false) {
    super(message);
    this.retryable=retryable;
  }
}

function describe(text) {
  const code=text.match(/(?:\[code:|"code"\s*:)\s*(\d{3,6})\b/i)?.[1];
  const [,reason,retryable]=reasons.find(([pattern])=>pattern.test(text)) ||
    [null,'Wrangler returned no usable confirmation. Check the stored edition before retrying.'];
  return new ReceiptError(reason+(code?' (Cloudflare code '+code+')':''),retryable);
}

export function d1Failure(error,stage) {
  const failure=error instanceof ReceiptError?error:describe(stripVTControlCharacters(String(error?.message??error)));
  return new ReceiptError('D1 failed while '+stage+'. '+failure.message,failure.retryable);
}

export function parseD1Receipt(output) {
  // Wrangler 4.92 can write the upload spinner to stdout even with --json.
  // Strip only leading progress lines, never search for nested result arrays.
  const text=stripVTControlCharacters(String(output??'')).trim().replace(/^(?:[├│][^\r\n]*\r?\n\s*)+/u,'');
  let data;
  try { data=JSON.parse(text); }
  catch { throw new ReceiptError('Wrangler returned incomplete or invalid JSON. Check the stored edition before retrying.',true); }
  if(!Array.isArray(data)||!data.length||!data.every(r=>r?.success===true&&Array.isArray(r.results))) {
    const failure=Array.isArray(data)?data.find(r=>r?.success!==true):data;
    throw describe(JSON.stringify(failure?.error??failure?.errors??{}));
  }
  return data.map(row=>row.results);
}
