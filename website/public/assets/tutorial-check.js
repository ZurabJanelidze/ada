// The tutorial supplies tasks and feedback. Proof validity comes from the
// same reader and strict checker as a Lab edition, with search disabled.
(() => {
'use strict';
const compact = text => text.trim().replace(/\s+/g,' ').replace(/\s*([.,():])\s*/g,'$1');
const source = (before,work) => [before,work.trim()].filter(Boolean).join('\n');

function help(lesson,work) {
  const specific = lesson.mistakes?.find(([pattern])=>new RegExp(pattern,'i').test(work));
  if(specific) return specific[1];
  if(/\bby\s+\[\d+\.\d+\]/i.test(work))
    return 'Square brackets point to a marked step inside the proof. To cite a declaration write its kind and number, for example `by Axiom 1.2`.';
  if(/\b(?:The proof is easy|Prove\b|The rest is easy)/i.test(work))
    return 'This exercise checks the steps you give it. Write the conclusions explicitly. You can explore proof search in the full editor.';
  if(lesson.kind!=='free' && /\bQED\.\s*\S/i.test(work)) return 'QED closes the whole proof. Move any remaining proof steps before it.';
  if(lesson.kind==='free')return 'Check the first theorem that fails. Do your assumptions supply each premise of the rule you cite? Use a separate line for each declaration and finish each proof with `QED.`.';
  const breakdown = str => str.trim().split(/(?<=\.)\s+(?=(?:\[|Assume |Let |Conclude |Deduce |We |QED))/i);
  const example = breakdown(lesson.solution), steps = breakdown(work);
  let same = 0;
  while(same<steps.length && same<example.length && compact(steps[same])===compact(example[same]))same++;
  if(same===steps.length && example[same] === 'QED.')
    return 'You have the last conclusion. Finish the proof with `QED.`';
  const opens = (work.match(/(?:^|\.\s+)(?:\[[\d.]+\]\s+)?(?:Let |Assume (?!moreover))/gi)||[]).length;
  const closes = (work.match(/\bWe have shown\b/gi)||[]).length;
  if(opens>closes && /\bQED\.$/i.test(work))
    return 'There may be an open subproof. Each `Let` or `Assume` here starts a local argument. Use `We have shown` to close the innermost one first.';
  if(closes>opens)
    return 'Check where the local argument begins. Each “We have shown” closes one earlier assumption or choice of variables.';
  return lesson.hints[same>0 ? 1 : 0];
}

// Exercises on declarations prescribe a particular vocabulary and a model.
// Recognise that specification separately from mathematical verification.
function requested(lesson,work) {
  if(lesson.kind==='extension' && !/^(?:Lemma|Theorem|Proposition|Corollary) (?:\([^)]+\) )?1\.13(?: \([^)]+\))?\. /i.test(work))
    return 'Begin with your own claim numbered 1.13. Choose Theorem, Lemma, Proposition or Corollary. Put its proof on the following line.';
  if(lesson.kind==='claim'){
    if(/^Conjecture\b/i.test(work))return 'A conjecture is still an open question. Change the first word to Theorem to request a proof check.';
    if(compact(work.split('\n')[0])!==compact(lesson.solution.split('\n')[0]))
      return 'Keep the first shoot statement and change only its heading to Theorem. Start the proof on the next line.';
  }
  if(lesson.kind==='write'){
    const draft=work.split(/\n+/).map(compact);
    const expected=lesson.solution.split('\n').map(compact);
    // Declaration order within a Formulators line is immaterial.
    if(lesson.id==='formulators' && draft.length===1 && /^Formulators 1\.1\./.test(draft[0])){
      const slots=s=>s.slice('Formulators 1.1.'.length,-1).split(/,(?!\))/).sort().join('|');
      if(slots(draft[0])===slots(expected[0]) && draft[0].endsWith('.'))return;
    }
    if(draft.length!==expected.length || draft.some((line,i)=>line!==expected[i]))
      return help(lesson,work);
  }
}

async function check(lesson,before,input,signal) {
  const work=input.trim(), manuscript=source(before,work);
  const fail=(text,title='Try another step')=>({ok:false,title,text});
  if(!work) return fail(lesson.hints[0],'Start here');
  if(/^\s*\/\/\s*@/m.test(work))return fail('Enter manuscript lines only. This practice area does not load file headers or extensions.');
  const requirement=requested(lesson,work);
  if(requirement)return fail(requirement,'Check the task');
  if(lesson.kind!=='write' && !/\bQED\s*\.$/i.test(work)){
    if(/\bQED\s*$/i.test(work))return fail('Add a full stop after QED.','Proof still open');
    const tip=help(lesson,work);
    return fail(tip+(tip.includes('QED')?'':' Finish the proof with `QED.`.'),'Proof still open');
  }
  const model=await window.adaReadingModel(manuscript,[]);
  const {verification:plan,rows}=model;
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  if(plan.imports.length || plan.boolean) return fail('Use the lesson’s own vocabulary and assumptions.');
  const target=plan.claims.at(-1);
  if(lesson.kind==='free'){
    if(!rows.some(row=>row.cmd==='theory'))return fail('Start your manuscript with a theory heading.');
    if(!rows.some(row=>row.cmd==='notation'))return fail('Declare the vocabulary of your theory with Formulators.');
    if(!target || !rows.some(row=>['theorem','lemma','proposition','corollary'].includes(row.cmd)))
      return fail('Add a theorem or lemma and prove it. Conjectures and axioms do not count as proofs.');
  }else if(lesson.kind!=='write'){
    // The completed paragraph must belong to the supplied claim. Prevent
    // adding an axiom, replacing the claim or checking an easier theorem.
    const given=before.split('\n').length;
    const declares=lesson.kind==='claim'||lesson.kind==='extension';
    if(!target || target.index!==given-(declares?0:1) ||
        !target.paragraph || rows.slice(target.index+1).some(row=>row.stamp))
      return fail(lesson.kind==='extension'?'State one new result and prove it from the existing theory without adding assumptions to the theory.':'Keep the theorem and its assumptions fixed. Enter only the proof below it.');
  }
  const broken=plan.lines.find(line=>line.startsWith('!citation-error '));
  if(broken)return fail(broken.slice(16)+' '+help(lesson,work),'Check the citation');
  if(plan.unfinished)return fail('Look for a missing full stop, an unclosed proof or an unfinished declaration. Each new declaration starts on its own line.','Unfinished sentence');
  const master=window.adaMasterclass;
  const report=await window.adaCheckPythonEditionV60(model,{signal});
  if(report.kernel!=='60')throw Error('Expected the v60 checker');
  if(!report.complete || report.confirmed!==plan.claims.length){
    const problem=plan.claims.find(claim=>report.verdicts[claim.stamp]!=='confirmed');
    const cmd=problem && rows[problem.index].cmd;
    const message=problem?'In the proof of '+(cmd==='introduce'?'theorem-definition':cmd)+' '+problem.stamp+', check what each step uses. ':'';
    return fail(message+help(lesson,work),problem?'Proof not confirmed':'Check the manuscript');
  }
  const score=master?.measure(report);
  const limit=lesson.limit;
  if(limit){
    if(!score)return fail('Your proof passed. The checker could not measure its steps. Try checking again.','Measurement unavailable');
    const many=score.count>limit.count,deep=score.depth>limit.depth;
    if(many||deep){
      const goal=many?'Aim for at most '+limit.count+' deductions.':'Aim for a depth sum of at most '+limit.depth+'.';
      return {...fail(goal+' '+lesson.hints[0],'Proof confirmed · keep refining'),score};
    }
  }
  return {ok:true,manuscript,count:report.confirmed,score};
}
window.adaLessonCheck = {source,check};
})();
