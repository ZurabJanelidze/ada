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
    codes.push(code);
  }
  const summary=combine(codes.map(c=>c[0]));
  // A missing proof can leave the summary unknown even when every
  // statement that could be read has a positive result.
  if (report.structure!=='?' && report.structure!==summary) return null;
  const result=report.structure+'|'+codes.join(',');
  return result.length<=90000 ? result : null;
}

export function readStructure(record) {
  const {structure_lines:packed,...rest}=record;
  if (packed) {
    rest.structure=packed[0];
    rest.structureLines=packed.slice(2).split(',').map(code=>!code?null:code.length===1?
      {value:code}:{value:code[0],steps:Array.from(code.slice(1),s=>s==='-'?null:s)});
  }
  return rest;
}
