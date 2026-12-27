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

export function packStructure(report, expectedLength) {
  if (!report || !valid(report.structure) || !Array.isArray(report.structureLines)) return null;
  const rows=report.structureLines;
  if (!rows.length || rows.length>90000 || (expectedLength!=null && rows.length!==expectedLength)) return null;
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
    // A line can contain several steps. Its optional suffix describes
    // their specialisations together, independently of the S/U/N grade.
    if (line.standard!==undefined) {
      if (typeof line.standard!=='boolean' || (report.standard===true && !line.standard)) return null;
      code+=line.standard?'+':'!';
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
  const known=typeof report.standard==='boolean' && !lines.includes('?');
  const result=known ? lines+(report.standard?'|1':'|0') : lines;
  return result.length<=90000 ? result : null;
}

export function standardFlag(flag) {
  return flag==='|1' || flag==='|0' ? {standard:flag==='|1'} : {};
}

export function readStructure(record) {
  const {structure_lines:packed,...rest}=record;
  if (packed) {
    const [,lines,flag]=packed.split('|');
    rest.structure=packed[0];
    if (!packed.includes('?')) Object.assign(rest,standardFlag('|'+flag));
    rest.structureLines=lines.split(',').map(code=>{
      if (!code) return null;
      const line={value:code[0]}, suffix=code.at(-1);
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
