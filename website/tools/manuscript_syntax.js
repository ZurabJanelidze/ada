// Vocabulary and punctuation shared by the Notebook and the reader.
// This file is pure text recognition. It runs without the checker, the
// document, a network connection or a DOM. A leading word only selects
// a text style in the Notebook. Proof interpretation belongs to the reader.
const leoArgumentRules=Object.freeze({
 assume:['Assume','Suppose','Consider','Let','Case'],
 conclude:['Then','Notice','Therefore','Hence','This','We','It','So','Conclude','Thus','Deduce','Similarly','Define'],
 reason:['By','From']
});
function leoStarter(text){
 const first=/^\s*([A-Za-z]+)(?=\s|[.,:;]|$)/.exec(text)?.[1];
 if(!first)return '';
 for(const [role,words] of Object.entries(leoArgumentRules))if(words.includes(first))return role==='reason'?'conclude':role;
 return ''
}
function leoProofHeading(text){
 return /^\s*Proof\.(?:\s|$)/.test(text)
}
// Goal words introduce a target, never evidence. Read only whole words at
// sentence level. A reference to Goal 1, a title, a bracketed expression,
// or an application such as want(p) is not another goal declaration.
const leoGoalWord=/(?<![\p{L}\p{M}\p{N}_\\])(?:goal|wish|want|would\s+like\s+to|try)(?![\p{L}\p{M}\p{N}_(])/iu;
function leoGoalLead(text){
 if(!leoGoalWord.test(text)||/^\s*(?:Prove|Compute|We\s+prove)\b/i.test(text))return;
 let depth=0;
 for(const part of text.matchAll(/[\[\](){}⟨⟩$]|[^\[\](){}⟨⟩$]+/gu)){
   const value=part[0];
   if('([{⟨'.includes(value)){depth++;continue}
   if(')]}⟩'.includes(value)){depth=Math.max(0,depth-1);continue}
   if(value==='$'){depth=depth?depth-1:1;continue}
   if(depth)continue;
   const word=leoGoalWord.exec(value);
   if(!word)continue;
   const at=part.index+word.index,end=at+word[0].length;
   if(text[end]==='('||/^\s+\d+(?:\b|$)/.test(text.slice(end))||
      /\b(?:by|as in|from|using|of|and)\s+$/i.test(text.slice(0,at)))continue;
   // Keep logical operators and the entire target in the normal statement
   // reader. Strip only the stock prose after the declaration word.
   const after=text.slice(end).match(/^(?:\s+(?:is|will\s+be)\b)?(?:\s+now\b)?(?:\s+to\b)?(?:\s+(?:show|prove|establish|obtain|derive|demonstrate|verify)\b)?(?:\s+that\b)?\s*[:,]?\s*/i)[0];
   return text.slice(0,end+after.length)
 }
}
const leoDepthCommand=/^\\(?:[+-]|(?:subproof|qed)(?![\p{L}\p{M}\p{N}_]))/u;
