/* Ada's local sentence index. The scripts that supply the cards contain no user
   data. A card's 100 keys share a small number of question stems. Addressing
   Ada and adding polite framing do not change the subject of a question. */
'use strict';
globalThis.AdaHelpSearch = (() => {
  const topics = ['casual', 'platform', 'technical', 'explain'];
  const lead = [
    '', 'Ada, ', 'Please tell me, ', 'I was wondering, ', 'Hi Ada, ',
    'I have a question. ', 'Could you tell me, ', 'Just curious, ', 'Quick question. ',
    'Can you help me with this? ', 'Hello, ', 'I’d like to ask, ', 'I’m curious, ',
    'Help me understand. ', 'May I ask, ', 'Hey Ada, ', 'I’d like to know, ',
    'I want to ask you something. ', 'Could you help? ', 'Here’s my question. ',
    'I’ve been wondering, ', 'Can I ask, ', 'One more question. ', 'Hello Ada, ',
    'I’d like your help. ', 'I’m wondering, ', 'Could I ask, ', 'Hi, ',
    'Can you tell me, ', 'I have another question. ', 'One thing I’m curious about. ',
    'There’s something I’d like to ask. ', 'I meant to ask, ', 'I wonder, '
  ];
  const lowerFirst = s => s.replace(/^(?!I\b)[A-Z](?=[a-z])/, c => c.toLowerCase());
  const clean = s => s.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").trim().replace(/[.!?]+$/u,'').trim();
  const prefixes = lead.slice(1).map(s=>s.toLowerCase().replace(/[’‘]/g,"'")).sort((a,b)=>b.length-a.length);
  function unwrap(value) {
    const start = prefixes.find(x=>value.startsWith(x));
    return start ? value.slice(start.length).trim() || value : value;
  }
  // Add alternate sentence structures before any salutations. In particular
  // "How do I …?" and "Show me how to …" are both first-class search keys.
  function stems(card) {
    const all = new Map();
    const add = s => {
      const key = clean(s);
      if (key && !all.has(key)) all.set(key,s.trim());
    };
    add(card.q);
    for (const q of card.aliases) add(q);
    for (const q of [card.q,...card.aliases]) {
      const body = q.replace(/[.?!]+$/,'');
      let m = body.match(/^(?:how (?:can|do|should) I|how to|show me how to) (.+)$/i);
      if (m) {
        for (const pattern of ['How can I @?', 'Show me how to @.', 'What’s the best way to @?',
          'I need help to @.', 'How do I @?', 'Could you show me how to @?']) add(pattern.replace('@',()=>m[1]));
      } else if ((m=body.match(/^(?:what is|what’s|what are|explain|define) (.+)$/i))) {
        for (const pattern of ['Explain @.', 'Could you describe @?', 'Tell me about @.',
          'Can you explain @ to me?', 'I want to understand @.']) add(pattern.replace('@',()=>m[1]));
      }
      if (all.size>=14) break;
    }
    return Array.from(all.values()).slice(0,18);
  }
  // Used for display, full-string tie breaks, audit and coverage tests. Generate
  // exactly 100 distinct sentences without keeping four million strings in RAM.
  function keys(card) {
    const result=[], used=new Set(), base=stems(card);
    for (const pre of lead) for (const q of base) {
      const full = pre+(/, $/.test(pre)? lowerFirst(q):q);
      const k = clean(full);
      if (used.has(k)) continue;
      result.push(full);
      used.add(k);
      if (result.length===100) return result;
    }
    throw Error('Too few distinct question stems for '+card.q);
  }
  const synonyms = new Map();
  for (const group of [
    'login signin logon', 'logout signout', 'signup register registration', 'pdf pdfs',
    'download downloading downloaded downloads', 'publish publishing published publishes publication',
    'search searching searches searched', 'check checking checks checked verify verified verification validate validation validating validated',
    'delete deleting deleted remove removing erase', 'start starting begin beginning', 'create creating making make',
    'write writing compose composing', 'save saving saved saves', 'recheck rechecking revalidate', 'explain explanation describe',
    'theory theories', 'result results', 'theorem theorems', 'axiom axioms', 'definition definitions',
    'lemma lemmas', 'proof proofs', 'prove proving', 'deduction deductions', 'line lines', 'statement statements',
    'rewrite rewrites rewriting', 'replace replacing replacement replacements', 'deduce deducing',
    'badge badges', 'saturation saturated', 'selection selections', 'witness witnesses', 'slot slots',
    'specialise specialize specialisation specialization', 'kernel kernels', 'v60 60',
    'command commands', 'problem problems issue issues', 'error errors', 'strategy strategies',
    'formulator formulators', 'variable variables', 'argument arguments', 'assumption assumptions',
    'section sections', 'subsection subsections', 'relation relations', 'set sets', 'number numbers',
    'example examples sample samples', 'pin pinned pinning', 'unpin unpinned unpinning',
    'confirmation confirmed confirm confirming', 'symbol symbols', 'inherit inheriting inherited inheritance',
    'draft drafts', 'view viewing', 'change changing modify modifying', 'graph graphs', 'catalogue catalog',
    'favourite favorite', 'colour color', 'hi hey hello greetings howdy', 'today todays', 'feel feeling',
    'thanks thank', 'manual manually', 'automatically automatic', 'cant cannot', 'not isnt doesnt dont wont'
  ]) for (const word of group.split(' ')) synonyms.set(word,group.split(' ')[0]);
  const weak = new Set('a an the for to in on of with by as at about and or if is are was be does do i am can should could would will may my me we our it this that please ada help like want need your you show tell how what where why when get use using'.split(' '));
  function words(s) {
    return s.replace(/\b(what|who|how|where|when|why)'s\b/g,'$1 is').replace(/\b(sign|log) (in|up|out)\b/g,'$1$2')
      .replace(/'/g,'').match(/[\p{L}\p{N}]+|[∀∃⇒⇔≠≤≥=<>+×↔→↦⊆∈∅¬∧∨:@#$%]/gu) || [];
  }
  function oneEdit(a,b) {
    if (Math.abs(a.length-b.length)>1) return false;
    if (a.length>b.length) return oneEdit(b,a);
    let i=0;
    while(i<a.length && a[i]===b[i]) i++;
    if (a.length!==b.length) return a.slice(i)===b.slice(i+1);
    return a.slice(i+1)===b.slice(i+1) ||
      (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
  }
  const contactKey='Can someone get back to me about my question?';
  function contact(key=contactKey,score=0,advice='') {
    return {kind:'support',key,score,handoff:true,
      a:'I can’t answer this on my own right now. '+(advice ||
        'Send me your question and I’ll give it some thought and get back to you here.')};
  }
  // A learner can paste a badge directly. Its numerical bound is open-ended,
  // so decode it instead of guessing the nearest prewritten example.
  function readBadge(text) {
    const phrase=text.match(/^(?:(?:what does|what is|explain|can you explain|how do i read) )?(?:the )?(?:v60 )?(?:badge )?((?:s(?:0|[1-9]\d{0,14})(?:i[012])?|i[012])a?)(?: badge)?(?: mean)?$/);
    if(!phrase)return;
    const value=phrase[1].toUpperCase();
    const [,bound,i,credit]=/^(?:S(\d+))?(?:I([012]))?(A?)$/.exec(value);
    const parts=[];
    if(bound!=null){
      parts.push('S'+bound+' means the proof is saturated.');
      parts.push(bound==='0'?'No replacement passes on any arguments.':
        'The largest number of argument occurrences passed by a single replacement is '+bound+'. Copies count separately.');
    }
    if(bound==='0' && i==='1' || Number(bound)<2 && i==='2') {
      parts.push('This combination cannot be a complete v60 badge. '+(i==='1' ?
        'I1 needs at least one nonempty partial selection.' : 'I2 needs at least two arguments to change order.'));
    }else if(i!=null){
      parts.push([
        'I0 means every replacement passes all arguments once in order or none.',
        'I1 means the arguments stay in order without repetition. At least one replacement passes some but not all of its arguments.',
        'I2 means at least one replacement changes the order. No replacement repeats an argument.'
      ][i]);
    }else if(Number(bound)>=2){
      parts.push('If this is the full badge, the missing I means some replacement repeats an argument.');
    }
    if(credit)parts.push('A records generation by [ADA].');
    const scan=['Check my manuscript','Choose Proof → Assign badges to scan existing proofs. Open a badge to see the details.'];
    const maps=['How do I read a map?', 'For inputs x, y, z, the body R(x,z) uses positions 1, 3 and meets I1. R(z,x) meets I2. R(x,x) repeats an argument and loses I.'];
    return {kind:'technical',key:'What does '+value+' mean?',score:1,a:parts.join(' '),replies:[
      [...maps,[scan]], [...scan,[maps]]
    ]};
  }
  function requestsPerson(s) {
    return /\b(?:talk|speak|chat|connect|contact|message|ask|email|reach|put me (?:in touch|through)|help from|need|want) (?:to |with )?(?:a |an |the )?(?:human|real (?:person|human)|person|administrator|maintainer|prof(?:essor)?\.?|someone|zurab|janelidze|support(?: team| agent)?)\b|\b(?:send|forward|pass on|escalate|refer) (?:this|my|the|it) (?:.{0,55} )?to (?:a human|support|prof|zurab|the team)|\b(?:get back to me|human support|human help|report a bug|report an issue|someone to (?:help|reply)|you (?:didn't|did not|don't) (?:answer|understand)|that (?:didn't|did not|doesn't) help)\b/i.test(s);
  }
  // Keep a compact index and materialise only the winning conversation.
  // An ordinal in a deterministic generator plus a stem number identifies
  // a sentence. The fingerprint is only a tie breaker, checked against text.
  function fingerprint(s) {
    let h=0;
    for(let i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i))|0;
    return h;
  }
  function grow(a){
    const next=new a.constructor(a.length*2);
    next.set(a);
    return next;
  }
  function index(sources) {
    const vocab=new Map(), dict=[], freq=[], cache=new Map();
    let terms=new Uint16Array(4*1024*1024), cursor=0, count=0, lines=0;
    let starts=new Uint32Array(400001), links=new Uint32Array(400000), hashes=new Int32Array(400000);
    function id(raw) {
      let idx=cache.get(raw);
      if (idx!==undefined) return idx;
      const word=synonyms.get(raw)||raw;
      idx=vocab.get(word);
      if (idx===undefined) {
        idx=dict.length;
        if(idx===65536)terms=Uint32Array.from(terms);
        vocab.set(word,idx); dict.push(word); freq.push(0);
      }
      cache.set(raw,idx);
      return idx;
    }
    function add(card) {
      const which=count++;
      const choices=stems(card);
      for(let k=0;k<choices.length;k++) {
        const literal=clean(choices[k]);
        const tokens=words(literal).map(id);
        if(!tokens.length) continue;
        if(cursor+tokens.length>terms.length)terms=grow(terms);
        if(lines===links.length){
          starts=grow(starts);links=grow(links);hashes=grow(hashes);
        }
        for(let n=0;n<tokens.length;n++)if(tokens.indexOf(tokens[n])===n) {
          terms[cursor++]=tokens[n];freq[tokens[n]]++;
        }
        starts[lines+1]=cursor;
        hashes[lines]=fingerprint(literal);
        links[lines++]=which*32+k;
      }
    }
    function finish() {
      cache.clear();
      const bins=[],weights=Float32Array.from(freq,(f,i)=>{
        (bins[dict[i].length] ||= []).push(i);
        if (weak.has(dict[i])) return ['how','where','why','what','you','ada'].includes(dict[i]) ? .64 : .24;
        return 1.6+Math.min(5,Math.log((1+lines)/(1+f))*.6);
      });
      const totals=new Float32Array(lines);
      for(let i=0;i<lines;i++)for(let j=starts[i];j<starts[i+1];j++)totals[i]+=weights[terms[j]];
      const flags=new Float32Array(dict.length), positions=new Uint16Array(dict.length);
      const recent=new Map();
      function lookup(n){
        if(recent.has(n))return recent.get(n);
        const kind=topics[Math.floor(n/10000)];
        let left=n%10000;
        for(const card of sources[kind]())if(!left--) {
          const result={card,kind,forms:stems(card)};
          if(recent.size===32)recent.delete(recent.keys().next().value);
          recent.set(n,result);return result;
        }
        throw Error('Missing conversation');
      }
      function nearest(text) {
        const full=clean(text.slice(0,2000)), raw=unwrap(full);
        if(!raw)return contact();
        const support=requestsPerson(full);
        const rawHash=fingerprint(raw), fullHash=fingerprint(full);
        flags.fill(0);
        let total=0, order=0;
        for (const token of new Set(words(raw))) {
          const term=synonyms.get(token)||token;
          let hit=vocab.get(term), factor=1;
          // A short unfamiliar word is rarely a reliable correction.
          if(hit===undefined && term.length>=5 && term.length<=25) {
            let matches=0;
            for(const size of [term.length,term.length-1,term.length+1]) {
              for(const k of bins[size]||[]) if(oneEdit(dict[k],term)&&freq[k]>matches) {
                matches=freq[k];hit=k;factor=.84;
              }
            }
          }
          if(hit===undefined) total+=5;
          else if(!flags[hit]) {
            total+=weights[hit];flags[hit]=weights[hit]*factor;
            positions[hit]=++order;
          }
        }
        if(!total)return contact();
        // Compare all the stems. Polite forms of the same question share
        // their score. Prefer exact wording, then word order and primary keys.
        let best=0,win=-1;
        for (let i=0;i<lines;i++) {
          let same=0,last=0,swaps=0;
          for(let j=starts[i];j<starts[i+1];j++){
            const id=terms[j];
            if(!flags[id])continue;
            same+=flags[id];
            if(positions[id]<last)swaps++;
            last=positions[id];
          }
          if(!same)continue;
          let score=2*same/(total+totals[i])/(1+swaps*.045);
          if(hashes[i]===fullHash)score=1.02;
          else if(hashes[i]===rawHash)score=1.01;
          if(links[i]%32===0)score+=.000002;
          if(score>best){win=i;best=score}
        }
        if(support && best<1.01) return contact('Can you get back to me about my question?',.99);
        if(best<1.01){
          const badge=readBadge(raw);
          if(badge)return badge;
        }
        if(win<0||best<.48)return contact(contactKey,best);
        const link=links[win],{card,kind,forms}=lookup(Math.floor(link/32));
        let key=forms[link%32];
        const exact=clean(key)===raw||clean(key)===full;
        if(exact && raw!==full)key=keys(card).find(s=>clean(s)===full)||key;
        const score=exact?1:Math.min(.95,best*.965);
        if(card.handoff)return {...contact(key,score,card.a),replies:card.replies};
        return {kind,key,score,a:card.a,replies:card.replies};
      }
      return {nearest,count,stems:lines};
    }
    return {add,finish};
  }
  async function build(sources,pause) {
    const engine=index(sources);
    let tick=performance.now();
    for (const kind of topics) {
      let count=0;
      for (const card of sources[kind]()) {
        engine.add(card);
        if(++count%100===0 && pause && performance.now()-tick>12){await pause();tick=performance.now()}
      }
      if (count!==10000) throw Error('Incomplete Ada library for '+kind);
    }
    return engine.finish();
  }
  return {keys,stems,build,topics,contact};
})();
