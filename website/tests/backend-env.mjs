// Exercise the Worker's actual SQL statements and migrations with in-memory SQLite.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const publicRoot = path.join(root, 'public');
const migrations = path.join(root, 'migrations');

export function fixtureImports(raw) {
  const header = raw.match(/^\uFEFF?\/\/ @imports (.*)$/m);
  if (!header) return [];
  const data = JSON.parse(header[1]);
  return data.gzip ? JSON.parse(gunzipSync(Buffer.from(data.gzip, 'base64'))) : data;
}

// These API tests mock the publisher's checker. The browser suite runs
// actual proofs and executes the Python files from the downloaded package.
export function fixturePython(raw) {
  let count = 0;
  try { count = fixtureImports(raw).length; }
  catch { /* Keep malformed-header cases for the Worker to reject. */ }
  const bodies = [];
  for (let i = 0; i <= count; i++) {
    const parent = i ? 'imported_' + i + ', ' : '';
    const target = i < count ? 'imported_' + (i + 1) : 'theory';
    const init = target + ' = ada.argument(' + parent + "theme='theory', auto_declare=True)\n";
    bodies.push(i < count ? init : '# Theory\n' + init + 'theories = (theory,)\n');
  }
  return {bodies};
}

export function makeEnv() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const file of readdirSync(migrations).filter(x => x.endsWith('.sql')).sort()) {
    db.exec(readFileSync(path.join(migrations, file), 'utf8'));
  }
  function prepare(sql, args = []) {
    const stmt = db.prepare(sql);
    return {
      bind: (...values) => prepare(sql, values),
      first: (field) => {
        const row = stmt.get(...args);
        return (field ? row?.[field] : row) ?? null;
      },
      all: () => ({ success: true, results: stmt.all(...args) }),
      run: () => ({ success: true, meta: stmt.run(...args) })
    };
  }
  return {
    DB: {
      prepare,
      batch(statements) {
        db.exec('BEGIN');
        try {
          const results = statements.map(q => q.all());
          db.exec('COMMIT');
          return results;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      },
      close: () => db.close()
    },
    ASSETS: {
      async fetch(req) {
        const uri = new URL(req.url || req);
        const file = path.resolve(publicRoot, '.' + decodeURIComponent(uri.pathname));
        if (!file.startsWith(publicRoot + path.sep)) return new Response(null, { status: 403 });
        try {
          return new Response(readFileSync(file));
        } catch {
          return new Response(null, { status: 404 });
        }
      }
    }
  };
}
