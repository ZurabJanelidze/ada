// One D1 file transaction. All manuscript and archive data are encoded as
// text literals. Only the reviewed uploader and the local rehearsal call this.
import {randomUUID} from 'node:crypto';
import {author} from './rh-editions.mjs';

const hex=s=>"CAST(X'"+Buffer.from(s,'utf8').toString('hex')+"' AS TEXT)";
function check(ok,message){if(!ok)throw Error(message)}

export function rhSQL({prime,existing,items},archiveFormat){
  return insertRH([prime,...existing],items,archiveFormat);
}

// A volume can extend one earlier volume without inheriting any theories.
export function standaloneRHSQL(item,extension){
  return insertRH(extension?[extension]:[], [item]);
}

function insertRH(predecessors,items,archiveFormat){
  // The first write precedes the guards. D1 serialises file imports and
  // rolls the file back if a guard fails, including a concurrent publication.
  const token=randomUUID().replaceAll('-','');
  const guard='ada_rh_guard_'+token,stage='ada_rh_text_'+token,sql=[];
  function add(statement){
    check(Buffer.byteLength(statement)<96000,'RH statement exceeds the D1 limit.');
    sql.push(statement+';');
  }
  const insist=condition=>add('INSERT INTO '+guard+' SELECT CASE WHEN ('+condition+') THEN 1 ELSE 0 END');
  add('CREATE TABLE '+guard+'(ok INTEGER NOT NULL CHECK(ok=1))');
  add('CREATE TABLE '+stage+'(k INTEGER,i INTEGER,chunk TEXT NOT NULL,PRIMARY KEY(k,i))');
  let key=0;
  function value(s){
    if(s.length<1000)return hex(s);
    const k=++key,bytes=Buffer.from(s);
    // Cut at UTF-8 boundaries. Keep hex literals within the statement limit.
    for(let start=0;start<bytes.length;){
      let end=Math.min(start+40000,bytes.length);
      while(end<bytes.length && (bytes[end]&192)===128)end--;
      add('INSERT INTO '+stage+' VALUES('+k+','+start+','+hex(bytes.subarray(start,end))+')');
      start=end;
    }
    return "(SELECT group_concat(chunk,'') FROM (SELECT chunk FROM "+stage+" WHERE k="+k+" ORDER BY i))";
  }

  const effective="coalesce(json_extract(c.cover,'$.title'),p.title)";
  const catalog='publications p JOIN drafts d ON d.id=p.draft_id JOIN accounts u ON u.id=d.owner '+
    'LEFT JOIN publication_covers c ON c.publication_id=p.id';
  const owner=hex(author);
  for(const b of predecessors){
    insist('EXISTS(SELECT 1 FROM '+catalog+' WHERE p.id='+hex(b.id)+' AND p.edition=1 AND p.use_boolean=0'+
      ' AND u.username='+owner+' AND p.author='+owner+' AND p.manuscript_hash='+hex(b.hash)+
      (b.storedRaw===undefined?'':' AND '+effective+'='+hex(b.title)+' AND p.raw='+value(b.storedRaw)+
        " AND json_extract(p.proof_stats,'$.sourceHash')="+hex(b.sourceHash))+')');
  }
  const stamp=hex(new Date().toISOString());
  for(const b of items){
    const stats=JSON.parse(b.proofStats), zip=b.archive, id=hex(b.id), draft=hex(randomUUID());
    const title=hex(b.title), normalized='lower(trim('+title+'))';
    insist('NOT EXISTS(SELECT 1 FROM publications WHERE id='+id+')');
    insist('NOT EXISTS(SELECT 1 FROM '+catalog+' WHERE (p.author='+owner+' OR u.username='+owner+') AND ('+
      'lower(trim(p.title))='+normalized+' OR lower(trim('+effective+'))='+normalized+
      ' OR p.manuscript_hash='+hex(b.hash)+'))');

    // The Lab uses a single immutable key for both rows of a large manuscript.
    // Honour the same account-specific workspace grant as the editor.
    const {stored,parts}=b.source;
    if(parts.length){
      insist('EXISTS(SELECT 1 FROM workspace_unlimited w JOIN accounts u ON u.id=w.owner WHERE u.username='+owner+')');
    }
    // Use the guarded source for this publication, including after retirement
    // of the incremental series. Volume I has no source publication.
    const from=predecessors.length
      ? ' FROM publications p JOIN drafts d ON d.id=p.draft_id WHERE p.id='+hex(predecessors[0].id)
      : ' FROM accounts d WHERE d.username='+owner;
    add('INSERT INTO drafts(id,owner,title,raw,revision,updated_at,source_publication_id,structure_lines) '+
      'SELECT '+draft+','+(predecessors.length?'d.owner':'d.id')+','+title+','+value(stored)+
      ',1,'+stamp+',NULL,'+value(b.structureLines)+from);
    insist('changes()=1');
    parts.forEach((part,i)=>add('INSERT INTO workspace_source_parts(source,part,data) VALUES('+
      hex(stored)+','+i+','+value(part)+')'));
    if(parts.length)insist('(SELECT count(*) FROM workspace_source_parts WHERE source='+hex(stored)+')='+parts.length);
    add('INSERT INTO publications(id,draft_id,revision,series_id,edition,author,title,raw,manuscript_hash,'+
      'use_boolean,parents,ancestors,summary,published_at,proof_stats,ada_source_hash,structure_lines) '+
      'SELECT '+id+',d.id,d.revision,d.id,1,'+owner+',d.title,d.raw,'+hex(b.hash)+",0,'[]','[]',"+
      value(b.summary)+','+stamp+','+value(b.proofStats)+",'',d.structure_lines FROM drafts d WHERE d.id="+draft);
    add('INSERT INTO publication_python(publication_id,edition,ancestors,source_hash,checker_version,format,'+
      'provenance,payload_hash,parts,deductions) SELECT id,edition,ancestors,'+hex(b.sourceHash)+','+
      hex(stats.version)+','+(b.format??archiveFormat)+",'publisher',"+hex(zip.digest)+','+zip.parts.length+','+
      zip.deductions+' FROM publications WHERE id='+id);
    zip.parts.forEach((part,i)=>add('INSERT INTO publication_python_parts(publication_id,part,data) VALUES('+
      id+','+i+",'"+part+"')"));
    insist('(SELECT count(*) FROM publication_python_parts WHERE publication_id='+id+')='+zip.parts.length);
  }
  add('DROP TABLE '+stage);
  add('DROP TABLE '+guard);
  return sql.join('\n')+'\n';
}
