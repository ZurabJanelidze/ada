// A publication is supplied by a browser. Its report is not permission to
// distribute arbitrary Python. Match the closed language emitted by
// _python_theory / _python_steps. Only the server adds imports and the loader.
const r = String.raw;
const line = pattern => new RegExp('^' + pattern + '$');
const invalid = () => { throw Error('Invalid Python replay.'); };

// Python repr(str), never prefixes, triple quotes, concatenations or physical
// line continuations. Escape, ordinary text and closing quote are disjoint.
const escape = r`\\(?:['"\\nrt]|x[\da-f]{2}|u[\da-f]{4}|U00(?:0[\da-f]|10)[\da-f]{4})`;
const str = r`(?:'[^'\\]*(?:${escape}[^'\\]*)*'|"[^"\\]*(?:${escape}[^"\\]*)*")`;
const tuple = r`\((?:${str},(?: ${str}(?:, ${str})*)?)?\)`;
const literal = r`(?:${str}|ada\.abstract\(${tuple}, ${str}\))`;

const number = r`\d+(?:_\d+)*`;
const root = r`(?:theory(?:_\d+)?|imported_\d+)`;
const proof = r`(?:proof_${number}|p\d+)`;
const owner = r`(?:${root}|${proof})`;
const result = r`(?:result_${number}|p\d+_result)`;
const options = r`(?:name=${str}, )?theme='(?:theory|fitch)', auto_declare=(?:True|False)`;
const start = line(r`(${root}) = ada\.argument\((?:(${root}|common), )?${options}\)`);
const header = new RegExp(start.source,'m');

// Read the logical parent from a validated module. Repeated sibling
// extractions keep the same parent even as the archive order advances.
export function replayParent(body) {
  const name = header.exec(body)?.[2];
  if (name === 'common') return name;
  return name ? Number(name.slice('imported_'.length)) : 0;
}
const child = line(r`(${proof}) = ada\.argument\((${owner})(?:, (?:theme='fitch'|${options}))?\)`);
// The shared specialisation command creates a temporary subproof with
// implicit declarations disabled. Only pN and this literal flag are emitted.
const fixedChild = line(r`(p[1-9]\d*) = ada\.argument\((${owner}), auto_declare=False\)`);
const selector = line(r`(proof_0_[1-9]\d*) = ada\.argument\((imported_[1-9]\d*)\)`);
const selectedFact = line(r`(proof_0_[1-9]\d*)\.restate\(${str}\)`);
// From v57 a parameter between supplied inputs can be unused. The serializer
// writes the constant ada.N only in the input list following the rule.
const application = input => r`${literal}(?:, ${input})*`;
const calls = args => line(r`(${owner})\.(?:` +
  r`(?:assume|restate)\(${literal}\)|end\(${literal}?\)|` +
  r`introduce\(${literal}, ${tuple}, ${literal}\)|` +
  r`conclude\((?:(${proof})|${args})\)|_apply\(${args}, full_only=True, outputs=${tuple}\)|` +
  r`learn_definition\((?:\1\.assume\(${literal}\), origin='axiom'|${result}, origin='theorem')\))`);
const legacyCall = calls(application(literal));
const omissibleCall = calls(application(r`(?:${literal}|ada\.N)`));
const conclude = line(r`${result} = (${owner})\.conclude\((${proof})\)`);
// Since v62, the parent may explicitly apply a premise-free closure.
// In v63 a proof can request this closure with an empty assumption.
const applyClosure = line(r`(?:${result} = )?(${owner})\.conclude\((${proof}), apply=True\)`);
const claim = line(r`claim_${number} = ${literal}`);
const note = line(r`ada\.note\(${str}, '(?:Goal|Conjecture)'\)`);
// From v61 the only emitted goal operation is a proof comment with a
// single quoted statement. It supplies neither evidence nor a declaration.
const comment = line(r`(${owner})\.comment\(${str}\)`);
const compare = line(r`if result_(${number}) != claim_\1:`);
const missing = line(r`if ada\._missing_components\(ada\.components\(claim_(${number})\), \(\), (${owner})\._fixed_tokens,`);
const scoped = line(r`(${owner})\._auto_declare = False`);
const premise = line(r`    (${owner})\.assume\(${str}\)`);

// v60 exports a single call with an ordered list of independently checked
// sources. Read a whole selection at a time, so quoted text can never supply a
// step, a name or an option. Keep the accepted grammar as narrow as the emitter.
const rewriteStart = new RegExp(r`^(${owner})\.(rewrite|deduce)\(`);
const indices = r`\([1-9]\d*,(?: [1-9]\d*(?:, [1-9]\d*)*)?\)`;
const selectionGrammar = inputs => new RegExp(r`(?:ada\.cite\(${str}\)|ada\.close\((${proof})\)|` +
  r`ada\.(use)\((?:${str}|(${proof}))` +
  r`${inputs}(?:, take=${indices})?(?:, keep=${indices})?` +
  r`(?:, full_only=True)?(?:, outputs=(${tuple}))?\))`, 'y');
const rewriteSource = selectionGrammar(r`(?:, (?:${literal}|ada\.N))*`);
// Deduce receives at most one quoted ADA statement per application. The
// kernel checks its replacements, including the binding of each target.
const deduceSource = selectionGrammar(r`(?:, ${str})?`);
const rewriteEnd = new RegExp(r`(?:, order=${indices})?\)$`, 'y');
function readRewrite(text, kernel) {
  const start = rewriteStart.exec(text);
  if (!start) return null;
  const source = start[2] === 'deduce' ? deduceSource : rewriteSource;
  let pos = start[0].length, applies = false;
  const outputs = [], closures = [];
  for (;;) {
    source.lastIndex = pos;
    const item = source.exec(text);
    if (!item) return null;
    const [,closed,use,applied,names] = item;
    if (closed || applied) {
      // The rewrite emitter names argument sources from v64 onward.
      if (!['64','65'].includes(kernel) || start[2] !== 'rewrite') return null;
      closures.push(closed || applied);
    }
    if (use) applies = true;
    if (names) outputs.push(names);
    pos = source.lastIndex;
    if (!text.startsWith(', ada.', pos)) break;
    pos += 2;
  }
  rewriteEnd.lastIndex = pos;
  return rewriteEnd.test(text) ? {owner:start[1], applies, outputs, closures} : null;
}

// Measure the selected edition's validated replay. A rewrite or deduce step
// with one or more applications counts once. Pure citations and the transfer
// of a completed child do not count as applications. Explicitly applying
// the child's closure is one application, even when binding its result.
export function countDeductions(source,kernel='53') {
  const application = /^(?:theory(?:_\d+)?|proof_\d+(?:_\d+)*|p\d+)\.(?:(?:conclude|_apply)\((?:['"]|ada\.abstract\()|(rewrite|deduce)\([^\n]*)/gm;
  let count = 0;
  for (const match of source.matchAll(application))
    if (!match[1] || readRewrite(match[0],kernel)?.applies) count++;
  // In v63 conclude('') records a conclusion block with zero entries.
  // There is no inference application to charge for that marker.
  if (['63','64','65'].includes(kernel))
    for (const _ of source.matchAll(/^(?:theory(?:_\d+)?|proof_\d+(?:_\d+)*|p\d+)\.conclude\((?:''|"")\)$/gm)) count--;
  if (source.includes(', apply=True)'))
    for (const _ of source.matchAll(new RegExp(applyClosure.source,'gm'))) count++;
  return count;
}

// A checked assumption includes *all* its newly pinned names as immediate
// statement components, even implicit ones. For example Axiom P(x) gives
// [P[]][x][P[x]]. Nested declarations belong to a rule and stay private.
function* pins(statement,kernel) {
  let depth=0, start=0;
  for(let i=0;i<statement.length;i++){
    if(statement[i]==='['){
      if(!depth++) start=i+1;
    } else if(statement[i]===']' && --depth===0){
      const token=statement.slice(start,i);
      // Mirror v63 _argument_shape. Only ! and : can have empty blocks.
      // A first block without ! is allowed only in a two-block inference.
      if(['63','64','65'].includes(kernel) && /^(?:(?:[!:](?:\[\])*|[@#](?:\[\])+)+|(?:\[\])+:(?:\[\])*)$/.test(token))continue;
      // Bare ordinary tokens only. Exclude groups, inference and argument
      // symbols, preserving spaces and arity in names like "[] is a set".
      if(!/\[(?!\])/.test(token) && !/^(?:\[\])*$|^(?:\[\])*:(?:\[\])+$|^(?:[@!:](?:\[\])+)+$/.test(token))
        yield token;
    }
  }
}

// Read the serialized spelling only. Python's repr can switch quotation
// marks depending on primes elsewhere in an assumption.
const quoted = new RegExp(str, 'g');
const publicAssumption = new RegExp('^('+root+')\\.(?:learn_definition\\(\\1\\.)?assume\\(');
const introduction = new RegExp('^('+owner+')\\.introduce\\(');
const namingResult = line('('+result+') = '+root+'\\.conclude\\(('+proof+')(?:, apply=True)?\\)');
const learnedName = line(root+"\\.learn_definition\\(("+result+"), origin='theorem'\\)");
const publicApplication = new RegExp('^'+root+'\\._apply\\(');
function spelling(literal) {
  return literal.slice(1,-1).replace(/\\(['"\\])/g, '$1');
}
// Imported modules establish spelling and arity for the initial scope. An
// explicit repeat of an inherited name must not count as a new declaration.
// Only the final module supplies the edition's totals.
export function countFormulators(source,kernel='53') {
  const roots=new Map();
  let result;
  for(const body of Array.isArray(source)?source:[source])
    result=moduleFormulators(body,roots,kernel);
  return result;
}
function moduleFormulators(source,roots,kernel) {
  let formulators=0, theoremFormulators=0;
  const names=new Map();
  let known=Object.create(null);
  function add(token, theorem=false) {
    if(!token || token in known) return;
    known[token]=true;
    if(theorem) theoremFormulators++;
    else formulators++;
  }
  // A theorem-definition can be emitted as an introduction or as a
  // checked naming subproof. Only the public step exports the new name.
  for (const match of source.matchAll(/^(?:    )?(?:(?:theory(?:_\d+)?|imported_\d+)[. ]|result_\d|proof_\d|p\d)[^\n]*/gm)) {
    const text=match[0].trimStart();
    const rootLine=start.exec(text);
    if(rootLine) {
      // Mirror local inheritance without copying a parent's entire scope.
      known=Object.create(roots.get(rootLine[2])??null);
      roots.set(rootLine[1],known);
      continue;
    }
    const assumption=publicAssumption.exec(text);
    if(assumption) {
      const raw=text.match(quoted)?.[0];
      if(raw) for(const token of pins(spelling(raw),kernel)) add(token);
      continue;
    }
    const intro=introduction.exec(text);
    if(intro) {
      const token=spelling(text.match(quoted)[0]);
      if(roots.has(intro[1])) add(token,true);
      else names.set(intro[1],token);
      continue;
    }
    const closed=namingResult.exec(text);
    if(closed) {
      // A naming claim and its proof can have different line numbers.
      names.set(closed[1],names.get(closed[2]));
      continue;
    }
    const definition=learnedName.exec(text);
    if(definition) {
      add(names.get(definition[1]),true);
      continue;
    }
    if(publicApplication.test(text)) {
      // An explicit output selected at theory level also pins a name.
      const outputs=text.slice(text.lastIndexOf(', full_only=True, outputs=('));
      for(const token of outputs.match(quoted)||[]) add(spelling(token));
    } else if(text.includes('.rewrite(') || text.includes('.deduce(')) {
      const step = readRewrite(text,kernel);
      if (step && roots.has(step.owner)) for (const tuple of step.outputs)
        for(const token of tuple.match(quoted)||[]) add(spelling(token));
    }
  }
  return {formulators,theoremFormulators};
}

// Index is zero-based in the ordered list of ancestors followed by the
// selected edition. A module can open a child of its parent, never edit it.
export function validateReplay(body, index, isMain, kernel='53', sourceParent=index-1) {
  const call = ['57','58','59','60','61','62','63','64','65'].includes(kernel) ? omissibleCall : legacyCall;
  if (typeof body !== 'string' || /[\0-\x09\x0b-\x1f\x7f-\x9f\u2028\u2029\ud800-\udfff]/u.test(body)) invalid();
  // Keep the memory cost independent of the number of blank or comment lines.
  let offset = 0;
  function next() {
    const end = body.indexOf('\n', offset);
    const text = body.slice(offset, end < 0 ? body.length : end);
    offset += text.length + 1;
    return text;
  }
  const owned = new Map(), roots = [];
  // Track identities, not variable names, because names can recur. Each
  // consumer inherited its enclosing scopes at the time of opening.
  function canClose(receiver, name) {
    const proof = owned.get(name);
    if (!proof?.ended || receiver.ended || receiver === proof) return false;
    if (proof.parent === receiver) return true;
    if (kernel === '65') {
      // An enclosing section can stay open. The selected result must
      // have finished before the fork and before any enclosing close.
      const visible = new Map([[receiver, Infinity]]);
      for (let branch = receiver; branch.parent; branch = branch.parent)
        visible.set(branch.parent, branch.opened);
      for (let source = proof; source.parent; source = source.parent) {
        if (visible.has(source)) return false;
        if (visible.has(source.parent)) return proof.ended < visible.get(source.parent);
        if (source.parent.ended && proof.ended >= source.parent.ended) return false;
      }
      return false;
    }
    for (let branch = receiver; branch.parent; branch = branch.parent)
      if (branch.parent === proof.parent) return proof.ended < branch.opened;
    return false;
  }
  let origin, main, ended = false, selected = false, sibling, common = false;
  while (offset < body.length) {
    const text = next();
    if (!text || text.startsWith('# ')) continue;
    if (ended) {
      if (selected || text !== 'theory = theories[-1]') invalid();
      selected = true;
      continue;
    }
    let m;
    if (!roots.length && kernel === '65' && index === 0 && !isMain && !common &&
        text === 'common = ada.argument()') {
      // The first source alone can create the anonymous common parent.
      // It is never an owned receiver, so no module can add premises to it.
      common = true;
    } else if (!roots.length && kernel === '65' && index >= 1 && (m = selector.exec(text))) {
      // A final sibling can supply a public statement through the shared
      // parent. Never let the main module append to either imported theory.
      if (!(sourceParent === 'common' || (sourceParent > 0 && sourceParent < index)) ||
          m[2] !== 'imported_'+index || owned.has(m[1]) ||
          selectedFact.exec(next())?.[1] !== m[1] || next() !== m[1]+'.end()') invalid();
      sibling ??= {parent:{}};
      owned.set(m[1], {parent:sibling, ended:offset});
    } else if ((m = start.exec(text))) {
      if (!roots.length) {
        main = m[1] === 'theory';
        origin = m[2];
        if (!main && !m[1].startsWith('imported_')) invalid();
        if (common || (sibling && sourceParent === 'common')) {
          if (origin !== 'common' || m[1] !== (isMain ? 'theory' : 'imported_' + (index + 1))) invalid();
        } else if (origin === 'common') invalid();
        else if (index !== undefined) {
          const parent = index ? 'imported_' + (sibling ? sourceParent : index) : undefined;
          if (m[1] !== (isMain ? 'theory' : 'imported_' + (index + 1)) || origin !== parent) invalid();
        }
      } else if (!main || m[1] !== 'theory_' + (roots.length + 1) ||
                 (m[2] !== origin && !owned.has(m[2]))) invalid();
      roots.push(m[1]);
      owned.set(m[1], {parent:owned.get(m[2]) ?? sibling?.parent, opened:offset});
    } else if (!roots.length) {
      invalid();
    } else if (['61','62','63','64','65'].includes(kernel) && (m = comment.exec(text))) {
      if (!owned.has(m[1])) invalid();
    } else if ((m = call.exec(text)) || (m = conclude.exec(text)) ||
               (['62','63','64','65'].includes(kernel) && (m = applyClosure.exec(text)))) {
      const receiver = owned.get(m[1]);
      if (!receiver || (m[2] && !owned.has(m[2]))) invalid();
      if (['64','65'].includes(kernel)) {
        if (m[2] && !canClose(receiver, m[2])) invalid();
        if (text.startsWith(m[1]+'.end(')) receiver.ended = offset;
      }
    } else if (['60','61','62','63','64','65'].includes(kernel) && (m = readRewrite(text,kernel))) {
      const receiver = owned.get(m.owner);
      if (!receiver || m.closures.some(name => !canClose(receiver, name))) invalid();
    } else if ((m = child.exec(text)) || (m = fixedChild.exec(text))) {
      if (!owned.has(m[2])) invalid();
      owned.set(m[1], {parent:owned.get(m[2]), opened:offset});
    } else if ((m = compare.exec(text)) || (m = missing.exec(text))) {
      if (m[2] && (!owned.has(m[2]) ||
          next() !== '                           known=' + m[2] + '._evidence()):')) invalid();
      if (next() !== '    raise ValueError("The proof does not establish " + claim_' + m[1] + ')') invalid();
    } else if ((m = scoped.exec(text))) {
      if (!owned.has(m[1]) || next() !== 'try:' || premise.exec(next())?.[1] !== m[1] ||
          next() !== 'finally:' || next() !== '    ' + m[1] + '._auto_declare = True') invalid();
    } else if (main && text.startsWith('theories = ')) {
      if (text !== 'theories = (' + roots.join(', ') + ',)') invalid();
      ended = true;
    } else if (!claim.test(text) && !note.test(text)) invalid();
  }
  if (!roots.length || main !== ended) invalid();
  return body;
}
