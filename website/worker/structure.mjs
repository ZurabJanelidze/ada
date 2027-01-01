// Store one small token per physical line, keeping prose positions and
// comment steps so that paragraph and Fitch layouts share the same index.
// The first character is the summary selected by catalogue queries.
const valid = value => typeof value==='string' && /^[SUN?]$/.test(value);
function combine(values) {
  if (values.includes('N')) return 'N';
  if (values.includes('?')) return '?';
  if (values.includes('U')) return 'U';
  return values.includes('S') ? 'S' : '?';
}

// A v60 reading separates the largest domain (only when saturated) and
// the weakest injection condition (even when unsaturated). Empty means
// neither applies. Null means the scan is incomplete, not a counterexample.
const grade=/^(?:S(0|[1-9]\d{0,14}))?(?:I([012]))?$/;
function gradeOf(rows) {
  let n=0,i=0,saturated=true,complete=true;
  for(const line of rows){
    if(!line)continue;
    const value=line.saturationBadge;
    if(value===null){complete=false;continue}
    const m=typeof value==='string'&&grade.exec(value);
    if(!m||line.value==='?'||(Array.isArray(line.steps)&&line.steps.includes('?'))||(line.value==='S')!==!!m[1])return false;
    if(m[1]){
      if(m[1]==='0'&&m[2]!=='0'||m[1]==='1'&&!['0','1'].includes(m[2]))return false;
      n=Math.max(n,Number(m[1]))
    }else saturated=false;
    i=Math.max(i,Number(m[2]??3));
  }
  return complete?(saturated?'S'+n:'')+(i===3?'':'I'+i):null;
}

export function packStructure(report, expectedLength) {
  if (!report || !valid(report.structure) || !Array.isArray(report.structureLines)) return null;
  if (report.freeSlots!==undefined && typeof report.freeSlots!=='boolean') return null;
  const rows=report.structureLines;
  if (!rows.length || rows.length>90000 || (expectedLength!=null && rows.length!==expectedLength)) return null;
  const graded=report.saturationVersion===60;
  if(graded){
    if(report.saturationKernel!==undefined&&!['53','54','55','57','58','59','60','61','62','63','64','65'].includes(report.saturationKernel))return null;
    if(report.adaGenerated!==undefined&&typeof report.adaGenerated!=='boolean')return null;
    const aggregate=gradeOf(rows);
    if(aggregate===false||report.saturationBadge!==null&&
       (report.structure==='?'||aggregate!==report.saturationBadge))return null;
  }
  const codes=[];
  for (const line of rows) {
    if (line===null) { codes.push(''); continue; }
    if (!valid(line?.value)) return null;
    let code=line.value;
    if (line.steps!=null) {
      const steps=line.steps;
      if (!Array.isArray(steps) || !steps.length || steps.some(s=>s!==null&&!valid(s)) ||
          combine(steps)!==line.value) return null;
      code+=steps.map(s=>s??'-').join('');
    }
    if(graded){
      // The vast majority of saturated lines pass on no arguments.
      // Implicit S0I0 is restricted to versioned, successfully read lines.
      if(line.saturationBadge!=='S0I0')code+='~'+(line.saturationBadge??'?');
      codes.push(code);
      continue;
    }
    // A line can contain several steps. Its optional suffix describes
    // their specialisations together, independently of the S/U/N grade.
    if (line.standard!==undefined) {
      if (typeof line.standard!=='boolean' || (report.standard===true && !line.standard)) return null;
      code+=line.standard?'+':'!';
    }
    if (line.freeSlots!==undefined) {
      if (typeof line.freeSlots!=='boolean' || (report.freeSlots===true && !line.freeSlots)) return null;
      code+=line.freeSlots?'f':'x';
    }
    codes.push(code);
  }
  const summary=combine(codes.map(c=>c[0]));
  // A missing proof can leave the summary unknown even when every
  // statement that could be read has a positive result.
  if (report.structure!=='?' && report.structure!==summary) return null;
  // The optional final field describes a separate property of the local
  // deductions. Older readings have no such field, even when saturated.
  const lines=report.structure+'|'+codes.join(',');
  if(graded){
    const credit=report.adaGenerated===undefined?'-':Number(report.adaGenerated);
    const kernel=report.saturationKernel??'';
    const packed=lines+'|v60:'+kernel+':'+(report.saturationBadge??'?')+':'+credit;
    return packed.length<=90000?packed:null;
  }
  // The old |0 or |1 field is unchanged when FS was not inspected.
  // A second bit records FS. A dash means Std is unknown.
  const standard=typeof report.standard==='boolean' ? Number(report.standard) : '-';
  const flags=typeof report.freeSlots==='boolean' ? '|'+standard+Number(report.freeSlots)
    : standard==='-' ? '' : '|'+standard;
  const result=lines.includes('?') ? lines : lines+flags;
  return result.length<=90000 ? result : null;
}

// Catalogue queries need only the last 32 characters of a reading.
export function specialisationFlags(tail) {
  const m=/\|v60:(5[345789]|6[012345])?:([^:]*):([01-])$/.exec(tail);
  if(m&&(m[2]==='?'||grade.test(m[2])))return {
    saturationVersion:60,saturationBadge:m[2]==='?'?null:m[2],
    ...(m[1]?{saturationKernel:m[1]}:{}),
    ...(m[3]==='-'?{}:{adaGenerated:m[3]==='1'})
  };
  const match=/\|([01-])([01])?$/.exec(tail);
  if (!match) return {};
  const result=match[1]==='-' ? {} : {standard:match[1]==='1'};
  if (match[2]) result.freeSlots=match[2]==='1';
  return result;
}

export function readStructure(record) {
  const {structure_lines:packed,...rest}=record;
  if (packed) {
    const [,lines,flag]=packed.split('|');
    rest.structure=packed[0];
    const flags=specialisationFlags('|'+flag);
    // Never let advisory authorship from a private draft confer credit
    // on a publication. Its own proof record supplies that separately.
    if(Object.hasOwn(rest,'adaGenerated'))delete flags.adaGenerated;
    if(flags.saturationVersion===60||!packed.includes('?'))Object.assign(rest,flags);
    rest.structureLines=lines.split(',').map(code=>{
      if (!code) return null;
      const line={value:code[0]};
      if(flags.saturationVersion===60){
        const [base,mark='S0I0']=code.split('~');
        line.saturationBadge=mark==='?'?null:mark;
        code=base;
      }
      if (code.endsWith('f') || code.endsWith('x')) {
        line.freeSlots=code.endsWith('f');
        code=code.slice(0,-1);
      }
      const suffix=code.at(-1);
      if (suffix==='+' || suffix==='!') {
        line.standard=suffix==='+';
        code=code.slice(0,-1);
      }
      if (code.length>1) line.steps=Array.from(code.slice(1),s=>s==='-'?null:s);
      return line;
    });
  }
  return rest;
}

// A partition moves whole declarations with their proof rows. Select the
// corresponding existing readings, then recompute the aggregate for that
// subset. The caller still checks the row and step layout of the new source.
export function splitStructure(packed,indices){
  if(!packed)return null;
  const report=readStructure({structure_lines:packed});
  delete report.adaGenerated;
  if(!indices)return report;
  const rows=indices.map(i=>report.structureLines[i]);
  if(rows.some(row=>row===undefined))return null;
  const content=rows.filter(Boolean);
  report.structureLines=rows;
  report.structure=combine(content.map(row=>row.value));
  if(report.saturationVersion===60){
    report.saturationBadge=gradeOf(rows);
  }else{
    for(const field of ['standard','freeSlots']){
      if(content.length&&content.every(line=>typeof line[field]==='boolean'))
        report[field]=content.every(line=>line[field]);
      else if(report[field]!==true)delete report[field];
    }
  }
  return report;
}
