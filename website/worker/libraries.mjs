// Libraries organise publications without changing ownership or inheritance.
const missing = 'Library not found.';
const conflict = 'This library has changed. Refresh and review it before saving again.';
const unpublished = 'Choose published theories only. Refresh the list if a publication was removed.';

async function list(db, user, {builtins, series, json}) {
  // Resolve current editions in the same snapshot as the visibility check.
  const bundled = [...builtins.values()].filter(item => !item.legacy).map(item => item.id);
  const {results} = await db.prepare(`
    SELECT l.id, l.name, l.description, l.is_public AS isPublic, l.revision,
      a.username AS owner, l.owner=? AS mine,
      (SELECT json_group_array(id) FROM (
        SELECT COALESCE(m.builtin_id, (
          SELECT p.id FROM publications p WHERE ${series('p')}=m.series_id
          ORDER BY p.edition DESC LIMIT 1
        )) AS id
        FROM library_theories m WHERE m.library_id=l.id
          AND (m.builtin_id IS NULL OR m.builtin_id IN (SELECT value FROM json_each(?)))
        ORDER BY m.position
      )) AS publicationIds
    FROM libraries l JOIN accounts a ON a.id=l.owner
    WHERE l.is_public=1 OR l.owner=?
    ORDER BY l.name COLLATE NOCASE, a.username, l.id`)
    .bind(user?.id ?? null, JSON.stringify(bundled), user?.id ?? null).all();
  const libraries = results.map(row => ({
    ...row, isPublic:!!row.isPublic, mine:!!row.mine,
    publicationIds:JSON.parse(row.publicationIds).filter(Boolean)
  }));
  return json({user,libraries});
}

export async function libraries(request, id, db, user, helpers) {
  const {input, json, rate, requireValue, uid, builtins, series} = helpers;
  const method = request.method;
  if (method === 'GET' && !id) return list(db, user, helpers);
  requireValue(id ? method==='PUT' || method==='DELETE' : method==='POST', 'Method not allowed.', 405);
  requireValue(user, 'Sign in to manage your libraries.', 401);
  await rate(db, 'edit-library', user.id, 120);
  const data = await input(request, 96_000);
  const fields = ['expectedUserId'];
  if (id) fields.push('revision');
  if (method !== 'DELETE') fields.push('name','description','isPublic','publicationIds');
  requireValue(Object.keys(data).every(key => fields.includes(key)), 'Unexpected library field.');
  requireValue(!Object.hasOwn(data,'expectedUserId') || data.expectedUserId===user.id,
    'Your signed-in account changed. Refresh and try again.', 409);
  if (id) {
    requireValue(Number.isSafeInteger(data.revision) && data.revision>0, 'Choose a valid library revision.');
  }
  const checkRevision = async () => {
    const current = await db.prepare('SELECT revision FROM libraries WHERE id=? AND owner=?')
      .bind(id,user.id).first();
    requireValue(current, missing, 404);
    requireValue(current.revision===data.revision, conflict, 409);
  };
  if (method === 'DELETE') {
    const deleted = await db.prepare('DELETE FROM libraries WHERE id=? AND owner=? AND revision=? RETURNING id')
      .bind(id,user.id,data.revision).first();
    if (!deleted) await checkRevision();
    return json({id});
  }

  const defaults = {description:'', isPublic:false, publicationIds:[]};
  const {name, description, isPublic, publicationIds} = id ? data : {...defaults,...data};
  requireValue(typeof name==='string' && name.trim() && name.length<=120 &&
    !/[\x00-\x1f\x7f\ud800-\udfff]/u.test(name), 'Use a library name of 1–120 characters.');
  requireValue(typeof description==='string' && description.length<=1000 &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ud800-\udfff]/u.test(description),
    'Use a description of up to 1,000 characters.');
  requireValue(typeof isPublic==='boolean', 'Choose public or private visibility.');
  requireValue(Array.isArray(publicationIds) && publicationIds.length<=1000,
    'Provide a list of up to 1,000 published theories.');
  requireValue(publicationIds.every(key => typeof key==='string' && /^[a-z0-9_-]{1,64}$/.test(key)), unpublished, 422);

  // Only the server can designate a bundled title. Every other ID must match
  // an actual publication, including when another author owns that theory.
  const members = JSON.stringify(publicationIds.map(key => {
    const item = builtins.get(key);
    return item && !item.legacy ? {builtin:key} : {publication:key};
  }));
  const valid = `NOT EXISTS (
    SELECT 1 FROM json_each(?) m LEFT JOIN publications p ON p.id=json_extract(m.value,'$.publication')
    WHERE json_extract(m.value,'$.builtin') IS NULL AND p.id IS NULL
  )`;
  const key = id || uid(), token = uid();
  const values = [name.trim(),description.trim(),Number(isPublic),token];
  const save = id
    ? db.prepare(`UPDATE libraries SET name=?, description=?, is_public=?, write_token=?, revision=revision+1
        WHERE id=? AND owner=? AND revision=? AND ${valid} RETURNING id`)
      .bind(...values,key,user.id,data.revision,members)
    : db.prepare(`INSERT INTO libraries (id,owner,name,description,is_public,write_token,revision)
        SELECT ?,?,?,?,?,?,1 WHERE ${valid} RETURNING id`)
      .bind(key,user.id,...values,members);

  // D1 runs the batch atomically. The token guards both membership writes
  // when a stale revision, lost publication or wrong owner blocks the first.
  // Keep only the first position of each series, even across older editions.
  const [saved] = await db.batch([
    save,
    db.prepare(`DELETE FROM library_theories WHERE library_id IN
      (SELECT id FROM libraries WHERE id=? AND write_token=?)`).bind(key,token),
    db.prepare(`INSERT INTO library_theories (library_id,position,series_id,builtin_id)
      SELECT l.id, min(m.key), ${series('p')}, json_extract(m.value,'$.builtin')
      FROM libraries l, json_each(?) m LEFT JOIN publications p ON p.id=json_extract(m.value,'$.publication')
      WHERE l.id=? AND l.write_token=?
      GROUP BY l.id, ${series('p')}, json_extract(m.value,'$.builtin')`).bind(members,key,token)
  ]);
  if (!saved.results.length) {
    if (id) await checkRevision();
    requireValue(false, unpublished, 422);
  }
  return json({id:key}, id ? 200 : 201);
}
