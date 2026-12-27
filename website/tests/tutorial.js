// Runs inside tools/preview_test.py, without the tutorial UI or any network.
const {check}=window.adaLessonCheck;
const lessons=window.adaTutorialChapters.flatMap(chapter=>chapter.lessons);
const byId=new Map(lessons.map(lesson=>[lesson.id,lesson]));
function assert(condition,message){
  if(!condition)throw Error(message);
}
const counts={
  'first-proof':1,'two-steps':1,together:1,'next-step':1,'any-square':1,reuse:2,
  'new-theory':0,formulators:0,observations:0,rule:0,theorem:1,
  definition:0,forward:1,reverse:1,warmth:1,inherit:2,
  'nested-assumptions':1,'missing-star':1,'two-cases':1,'flare-witness':1,
  'substitute-equals':1,'equality-chain':1,'ferries-return':1,'ferries-meet':2,
  'ferries-transfer':3,'ferries-converse':4,'ferries-test':5,'own-theory':1
};
assert(byId.size===lessons.length,'Duplicate lesson ID');
assert(lessons.length===Object.keys(counts).length,'Check expected lesson count');
let accepted=0,rejected=0;
async function accept(lesson,answer,before=lesson.before){
  const result=await check(lesson,before,answer);
  assert(result.ok,lesson.id+' rejected a valid solution. '+result.text);
  assert(result.count===counts[lesson.id],lesson.id+' wrong proof count '+result.count);
  assert(result.manuscript===[before,answer.trim()].filter(Boolean).join('\n'),
    lesson.id+' changed the learner’s source');
  accepted++;
  return result.manuscript;
}
async function reject(lesson,answer,reason){
  const result=await check(lesson,lesson.before,answer);
  assert(!result.ok,lesson.id+' accepted '+reason);
  assert(result.title && result.text,lesson.id+' offered no feedback for '+reason);
  rejected++;
  return result;
}

for(const lesson of lessons){
  assert(Object.hasOwn(counts,lesson.id),'Missing counts for '+lesson.id);
  assert(lesson.hints.length>=2 && lesson.why,lesson.id+' lacks guidance');
  await reject(lesson,lesson.starter,'unfinished starter');
  await accept(lesson,lesson.solution);
}

const first=byId.get('first-proof');
// Two valid specialisations. This would catch a switch to matching model answers.
await accept(first,'Conclude by Axiom 1.2: a is rectangular.\nQED.');
await reject(first,'Conclude a is rectangular. QED.','unsupported conclusion');
await reject(first,'Conclude by Axiom 1.3: a is rectangular. QED.','unrelated axiom');
await reject(first,'Conclude a is square. QED.','a different goal');
await reject(first,'Conclude by [1.2] with a: a is rectangular. QED.','unknown local reference');
await reject(first,'Axiom 1.5. a is rectangular.\nTheorem 1.6. a is rectangular.\nConclude a is rectangular. QED.',
  'changing the assumptions and goal');
await reject(first,first.solution+'\nTheorem 1.5. a is square.\nConclude a is square. QED.',
  'an extra declaration after the target');
await reject(first,'// @use ADA_Boolean\n'+first.solution,'file directive');

const pair=byId.get('together'), chain=byId.get('next-step');
await reject(pair,pair.choices[0]+' QED.','using the same input twice');
await reject(chain,chain.choices[0]+' QED.','stating the intended result without the premises');
const mixed=await reject(chain,chain.choices[2]+' '+chain.solution,'using a sibling result as evidence');
assert(mixed.text.includes('cannot see'),'Missing feedback about the evidence available at the start');
await accept(chain,chain.solution.replace(' and by Axiom 1.2 with b: a is rectangular,',': a is rectangular. Conclude by Axiom 1.2 with b:'));

const words=byId.get('formulators');
await accept(words,'Formulators 1.1. t, s, Warm(), In(,), Damp(), Sprouts().');
await reject(words,words.solution.replace('In(,)','In()'),'incorrect arity');
for(const [id,from,to] of [
  ['observations','In(s,t)','In(t,s)'],['rule','Sprouts(x)','Sprouts(y)'],
  ['theorem','Theorem','Conjecture'],['definition',' and ',' or '],
  ['reverse','reverse','forward'],['substitute-equals','#3','#4']
]){
  const lesson=byId.get(id);
  const answer=lesson.solution.replace(from,to);
  assert(answer!==lesson.solution,id+' invalid test mutation');
  await reject(lesson,answer,'replacing '+from+' with '+to);
}

// A valid alternative with line breaks must carry into the next proof.
// Check each subsequent manuscript includes all previous declarations.
const project=window.adaTutorialChapters.find(chapter=>chapter.sequence).lessons;
for(let i=1;i<project.length;i++){
  const prior=project[i-1];
  assert(project[i].before.startsWith(prior.before+'\n'+prior.solution+'\n'),
    project[i].id+' lost its parent manuscript');
}
const alt=project[0].solution.replace('Axiom 1.2','reverse a trip').replaceAll('. ','.\n');
const previous=await accept(project[0],alt);
await accept(project[1],project[1].solution,previous+'\n'+project[1].before.split('\n').at(-1));

const own=byId.get('own-theory');
const fresh=[
  'Theory 1 (Birds).',
  'Formulators 1.1. b, Swan(), Bird().',
  'Axiom 1.2. Swan(b).',
  'Axiom 1.3. For any x, if Swan(x) then Bird(x).',
  'Lemma 1.4. Bird(b).',
  'Conclude by Axiom 1.3 with b: Bird(b). QED.'
].join('\n');
await accept(own,fresh);
await reject(own,fresh.replace('Lemma 1.4.','Conjecture 1.4.'),'an unproved conjecture');
await reject(own,fresh.replace('Axiom 1.2. Swan(b).',''),'a missing premise');
return {lessons:lessons.length,accepted,rejected};
