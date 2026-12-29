// Leo's input catalogue is shared by the editor, workers and command
// reference. Words in a clause are read independently of its position.
// A leading reason starts a new entry even after a series of assumptions.
const leoArgumentRules=Object.freeze({
 assume:['Assume','Suppose','Consider','Let','Case'],
 conclude:['Then','Notice','Therefore','Hence','This','We','It','So','Conclude','Thus','Deduce','Similarly','Define'],
 reason:['By','From']
});
function leoLeadPattern(...variants){
 return new RegExp('^(?:'+variants.map(v=>v.source).join('|')+')\\b','i')
}
// A modal or sequencing word has no proof role by itself. Read it only
// together with a verb. The second verb may share the first one's subject,
// as in “We first suppose ... and then conclude ...”.
function leoClauseVerb(verb,conditional=false){
 const sequence=/(?:(?:first(?:ly)?|initially|next|then|now|finally|lastly|subsequently|afterwards?|thus|therefore|hence|so|consequently|accordingly|as\s+a\s+result|in\s+particular|to\s+begin\s+with)[,:]?\s+)?/;
 const subject=/(?:(?:we|i|one|let\s+us|let['’]s)\s+)?/;
 const modifiers=/(?:(?:can|could|may|might|must|shall|should|will|would|are\s+able\s+to|have\s+to|first(?:ly)?|next|then|now|finally|also|further|moreover|initially|subsequently|therefore|thus|hence|consequently|immediately|directly|clearly|necessarily|simply|temporarily|freely|safely|in\s+turn)\s+){0,5}/;
 return new RegExp((conditional?/(?:if\s+(?=we\s|i\s|one\s))?/.source:'')+
   sequence.source+subject.source+modifiers.source+verb.source)
}

// Each family has a human-readable list of cues, a specimen and the
// actual lead patterns. Compile once per role, in order of precedence.
// Longer instructions such as “by assuming” precede a generic “by”.
const leoClauseForms=[
 ['assume','Assume, suppose, presume, consider or take as given','We first suppose we have any x',
   leoClauseVerb(/(?:assume|suppose|presume|consider|take\s+as\s+given)(?:\s+(?:first|now|also|further|moreover))?(?:\s+that)?/,true)],
 ['assume','Assuming, supposing or presuming','Assuming that P(a)',
   /(?:(?:by|on|upon|while|after|when|also)\s+)?(?:(?:first|initially|temporarily|simply)\s+)?(?:assuming|supposing|presuming)(?:\s+(?:also|further|now|that))?(?:\s+that)?/],
 ['assume','Under an assumption, premise, condition or hypothesis','Under the assumption that P(a)',
   /(?:working\s+)?(?:under|with|on|from|given|based\s+on|starting\s+from|subject\s+to|making|using|taking)\s+(?:(?:an?|the|our|this|additional|further)\s+)*(?:assumption|hypothesis|premise|supposition|condition)(?!\s+\d+\b)(?:\s+(?:that|of))?/],
 ['assume','Taking a fact as given','Taking P(a) as given',
   /(?:by\s+)?taking\s+(?:it\s+)?as\s+given(?:\s+that)?/,
   /(?:by\s+)?taking(?=\s+\S[^,;]*?\s+as\s+(?:given|an?\s+(?:assumption|hypothesis|premise))\b)/],
 ['assume','Given, granted or provided','Given P(a)',
   /(?:granted|provided)(?:\s+that)?/,
   /(?:given|(?:if\s+)?we\s+are\s+given)(?:\s+that)?/],
 ['assume','Let or case','Let x be any',
   /let(?!\s+us\b|['’]s\b)/,
   /case(?:\s+\d+(?=:))?/],
 ['goal','Goal, aim or objective','Our goal is to prove Q(a)',
   /(?:(?:then|now|next|finally)[,:]?\s+)?(?:(?:our|my|the|a|this)\s+)?(?:(?:next|new|current|remaining)\s+)?(?:goal|aim|objective)\s+(?:here\s+)?(?:is|will\s+be)(?:\s+now)?(?:\s+to)?(?:\s+(?:show|prove|establish|obtain|derive|demonstrate|verify|deduce|conclude|check))?(?:\s+that)?/],
 ['goal','Want, wish, try, seek, need, intend, hope or would like','We wish to show Q(a)',
   leoClauseVerb(/(?:want|wish|aim|try|would\s+like|need|seek|intend|hope)(?:\s+to)?(?:\s+(?:show|prove|establish|obtain|derive|demonstrate|verify|deduce|conclude|check))?(?:\s+that)?/)],
 ['goal','To prove, show or establish','To prove Q(a)',
   /(?:(?:it\s+)?remains\s+|in\s+order\s+)?to\s+(?:show|prove|establish)(?:\s+that)?/],
 ['conclude','Gives, yields, giving, yielding or resulting in after a deduction','Yielding y=x',
   /(?:(?:thereby|thus|hence)\s+)?(?:gives|yields|giving|yielding|producing|resulting\s+in)(?:\s+us)?/],
 ['conclude','To get, obtain, infer or deduce after a deduction','To obtain y=x',
   /to\s+(?:get|obtain|infer|deduce|derive|conclude|yield|give|produce|establish)(?:\s+that)?/],
 ['conclude','Get, obtain, deduce, infer, derive, see, conclude, notice or establish','We can conclude Q(a)',
   leoClauseVerb(/(?:get|obtain|deduce|infer|derive|find|see|conclude|know|notice|observe|establish|arrive\s+at|show|prove|demonstrate|verify)(?:\s+that)?/)],
 ['conclude','We have or I have','We clearly have y=y',
   /(?:(?:then|thus|therefore|hence|so|consequently|accordingly|as\s+a\s+result|in\s+particular|now|finally)[,:]?\s+)?(?:we|i)\s+(?:(?:can|may|now|also|then|thus|immediately|therefore|hence|directly|clearly|must|necessarily)\s+)*have(?:\s+that)?/],
 ['conclude','It follows, it is clear, evident or immediate','It follows that Q(a)',
   /(?:then\s+|thus\s+|hence\s+|therefore\s+|so\s+)?it\s+(?:(?:now|then|therefore|immediately|clearly)\s+)*(?:follows(?:\s+directly)?|is\s+(?:clear|evident|immediate))(?:\s+that)?/],
 ['conclude','This gives, yields, implies, entails or means','This yields Q(a)',
   /(?:this|that|which)\s+(?:(?:then|now|also|immediately)\s+)?(?:gives(?:\s+us)?|yields|implies|entails|means|establishes|leads\s+to)(?:\s+that)?/],
 ['conclude','This shows or proves','This shows that Q(a)',
   /this\s+(?:shows|proves)(?:\s+that)?/],
 ['conclude','The conclusion, result or consequence is','The conclusion is Q(a)',
   /the\s+(?:conclusion|result|consequence)\s+is(?:\s+that)?/],
 ['conclude','Then, thus, hence, therefore, consequently or so','Therefore, Q(a)',
   /(?:then|thus|hence|therefore|consequently|so)(?:\s+that)?/],
 ['reason','In a statement, replace or substitute','In y=y, replace the second y with x',
   /in(?=\s+[^,;]+[,;]\s+(?:(?:we|now|by)\s+)*(?:replac(?:e|ing)|substitut(?:e|ing))\b)/],
 ['reason','By substitution of or by replacement of','By substitution of x for the second y in y=y',
   /(?:by\s+)?(?:the\s+)?(?:substitution|replacement)\s+of/],
 ['reason','Substitute a term or replace an occurrence','Now, substitute x in the place of the second y in y=y',
   leoClauseVerb(/(?:substitute|replace)/)],
 ['reason','By or from','By Theorem 1.1',
   new RegExp(leoArgumentRules.reason.join('|'))],
 ['reason','Using, via, since, because, through or as a result of','Since P(a)',
   /using|via|since|because|through|as\s+(?:a\s+(?:result|consequence)\s+of|in)/],
 ['reason','According to, due to, based on or following from','According to Axiom 1.2',
   /(?:according|due|owing|thanks)\s+to|(?:based|relying)\s+on|(?:as\s+)?(?:it\s+)?follows\s+from/],
 ['reason','In view of, on the basis of or with the help of','In view of Axiom 1.2',
   /in\s+(?:view|light|consequence)\s+of|on\s+(?:account|the\s+basis)\s+of|with\s+the\s+(?:help|aid)\s+of/],
 ['reason','Applying, invoking, citing or restating','Applying Axiom 1.2',
   /applying|invoking|appealing\s+to|citing|repeating|reiterating|restating/],
 ['reason','Apply, use, cite or restate','Apply Axiom 1.2',
   /apply|use|invoke|cite|repeat|restate|speciali[sz]e|instantiate/],
 ['reason','Substituting, replacing, instantiating or specialising','Substituting a for x in Theorem 1.1',
   /substituting|replacing|instantiating|speciali[sz]ing/],
];
const leoClauseLeads=['assume','goal','conclude','reason'].map(role=>[
 role,leoLeadPattern(...leoClauseForms.filter(f=>f[0]===role).flatMap(f=>f.slice(3)))
]);
const leoRoleNames={assume:'Assumption',conclude:'Conclusion',goal:'Goal',reason:'Reason'};
const leoLabelForms=['assume','conclude','goal'].map(role=>[role,leoRoleNames[role]]);
const leoLabelText='\\((?:'+leoLabelForms.map(([,name])=>name).join('|')+')(?:[ \\t]+[1-9]\\d*)?\\)';
const leoClauseLabel=new RegExp('^(?:'+leoLabelText+'|\\[[\\d.]*\\])\\s*','i');
const leoEndLabel=new RegExp('\\s*'+leoLabelText+'$','i');
// A bare statement needs evidence of a clause boundary. The two
// positions share the same reason vocabulary and the same checker.
const leoCitationWords=[...leoArgumentRules.reason,'Using','Via','Applying','Invoking','Citing'];
const leoCitationLead=new RegExp('^(?:'+leoCitationWords.join('|')+')$','i');
const leoCitationTail=new RegExp('\\s+('+leoCitationWords.join('|')+')\\s+(?=\\S)','i');
// A standalone command can have additional syntax for proof search,
// witnesses, declarations or direct deductions. Leave these to the
// original readers. Other single clauses use their compound meanings.
const leoMethodResult=/^(?:to\s+|(?:(?:thereby|thus|hence)\s+)?(?:gives|yields|giving|yielding|producing|resulting)\b)/i;
function leoStandaloneClause(role,lead,text){
 if(!lead||leoRecapLead.test(text))return false;
 if(role==='reason')return true;
 if(role==='assume')return !/^(?:let|case|consider|assume|suppose)(?:\s+that)?$/i.test(lead)&&
   !/^Assume(?:\s+that)?\s+(?:we are given|further|furthermore|moreover)\b/i.test(text);
 if(role==='goal')return !/^Goal\b/i.test(text)&&!leoGoalLead(text);
 if(role!=='conclude'||leoMethodResult.test(lead))return false;
 if(/^We (?:prove|have shown|(?:therefore )?conclude)\b|^Conclude\b|^This gives a contradiction|^We obtain a contradiction/.test(text))return false;
 if(/^(?:we|i)\s+.+\s+have(?:\s+that)?$/i.test(lead)||leoSequentialConclusion.test(lead))return true;
 return !/^(?:We (?:have|obtain|see|know|find|deduce|notice|get|infer|derive|observe)|This (?:gives|yields|shows|implies|means)|It (?:follows|is clear|is evident)|Then|Thus|Therefore|Hence|So|Notice|Deduce)(?:\s+that)?$/i.test(lead)
}
const leoMethodTemplates=[
 ['Substitution → Conclusion','Now, substitute x in the place of the second y in y=y to obtain y=x.'],
 ['Substitution yielding a result','Substituting x for the second y in y=y yields y=x.'],
 ['Replacement → Conclusion','In y=y, replace the second y with x to obtain y=x.'],
 ['Conclusion → First occurrence','Then y=x by substituting y in the place of the first x in x=x.'],
 ['Conclusion → Substitution','We obtain y=x by substitution of x for the second y in y=y.'],
 ['Conclusion → Replacement','We obtain y=x by replacing the second occurrence of y in y=y with x.']
];
const leoBareTemplates=[
 ['reason conclude','By Theorem 1.1, y=y.','From Theorem 1.1, y=y.','Applying Theorem 1.1, y=y.'],
 ['conclude reason','y=y by Theorem 1.1.','y=y from Theorem 1.1.','y=y using Theorem 1.1.']
];
// Keys describe manuscript order. A label attaches to its step and never
// consumes a checker line. Reasons attach to the claim, or hint at a goal.
const leoSentenceTemplates={
 'reason':'Applying Axiom 1.2.',
 'assume reason':'Assuming P(a), apply Axiom 1.2.',
 'reason assume':'Apply Axiom 1.2 assuming P(a).',
 'assume conclude':'Assuming P(a), we get Q(a).',
 'conclude assume':'We get Q(a) by assuming P(a).',
 'reason conclude':'By Axiom 1.2, we have Q(a).',
 'conclude reason':'We have Q(a) from Axiom 1.2.',
 'assume conclude reason':'Assuming P(a), we get Q(a) by Axiom 1.2.',
 'assume reason conclude':'Assuming P(a), by Axiom 1.2 we get Q(a).',
 'reason assume conclude':'By Axiom 1.2, assuming P(a), we get Q(a).',
 'reason conclude assume':'By Axiom 1.2, we get Q(a) assuming P(a).',
 'conclude assume reason':'We get Q(a) by assuming P(a) since Axiom 1.2.',
 'conclude reason assume':'We get Q(a) by Axiom 1.2 under the assumption that P(a).',
 'reason conclude reason':'Since P(a), we get Q(a) by Axiom 1.2.',
 'assume goal':'Assuming P(a), our goal is to prove Q(a).',
 'goal assume':'Our goal is to prove Q(a) under the assumption that P(a).',
 'goal reason':'Our goal is to prove Q(a) by Axiom 1.2.',
 'reason goal':'Using Axiom 1.2, our goal is to prove Q(a).',
 'assume goal reason':'Assuming P(a), our goal is to prove Q(a) by Axiom 1.2.',
 'assume reason goal':'Assuming P(a), using Axiom 1.2, our goal is to prove Q(a).',
 'reason assume goal':'Using Axiom 1.2, assuming P(a), our goal is to prove Q(a).',
 'reason goal assume':'Using Axiom 1.2, our goal is to prove Q(a) assuming P(a).',
 'goal assume reason':'Our goal is to prove Q(a) assuming P(a), using Axiom 1.2.',
 'goal reason assume':'Our goal is to prove Q(a) by Axiom 1.2 assuming P(a).'
};
