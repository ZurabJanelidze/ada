import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const js=readFileSync(new URL('../tools/leo_reasons.js',import.meta.url),'utf8');
const read=runInNewContext(js+'\nleoReasonCommand',{});
function command(reason,want,body='Q(a)'){
 const {phrase,error,inputs,references}=read(reason,body);
 assert.equal(phrase,want,reason+' → '+(phrase||error));
 for(const ref of references){
   assert.equal(reason.slice(ref.from,ref.to),ref.raw,reason);
   assert.equal(phrase.slice(ref.commandFrom,ref.commandTo),ref.raw,reason)
 }
 for(const arg of inputs){
   assert.equal(reason.slice(arg.from,arg.to),arg.value,reason);
   assert.equal(phrase.slice(arg.commandFrom,arg.commandTo),arg.value,reason);
   if(arg.parameter){
     assert.equal(reason.slice(arg.parameterFrom,arg.parameterTo),arg.parameter,reason);
     assert.equal(phrase.slice(arg.parameterCommandFrom,arg.parameterCommandTo),arg.parameter,reason)
   }
 }
}
test('Leo requires explicit applications and checks supplied evidence',()=>{
 for(const lead of ['by','Since','using','as follows from','because of','according to','in view of','by applying','by means of','based on','by invoking','by appealing to'])
   command(lead+' Axiom 1.2','Conclude by Axiom 1.2: Q(a)');
 for(const lead of ['using','by','since','from','as in','by citing','by restating'])
   command(lead+' Assumption 1','Conclude that Q(a) from Assumption 1');
 command('since P(a)','Conclude that Q(a) from P(a)');
 for(const reason of ['by Axiom 1.2 since P(a)','by applying Axiom 1.2 to P(a)','since P(a) by Axiom 1.2','from P(a) by applying Axiom 1.2'])
   command(reason,'Conclude that Q(a) from P(a) by Axiom 1.2');
 command('by applying Axiom 1.2 to Assumption 1 with a for x','Conclude that Q(a) from Assumption 1 by Axiom 1.2 with a for x');
 command('by the reverse direction of Definition 1.2','Conclude by the reverse direction of Definition 1.2: Q(a)')
});
test('Substitutions support named, positional and simultaneous inputs with nested terms',()=>{
 for(const r of ['substituting a for x in','replacing x by a in','replacing x with a in','the substitution x := a in','setting x = a in','substitution of a for x into','putting a in place of x in'])
   command('by '+r+' Theorem 1.2','Conclude by Theorem 1.2 with a for x: Q(a)');
 for(const r of ['with a for x','where x = a','with x replaced by a','with x ↦ a','with x |-> a',', substituting a for x'])
   command('by Theorem 1.2 '+r,'Conclude by Theorem 1.2 with a for x: Q(a)');
 for(const reason of ['by replacing x and y with F(a,b) and d respectively in Rule','by substituting F(a,b), d for x, y in Rule','by Rule with x = F(a,b) and y = d','by Rule with F(a,b) for x and d for y'])
   command(reason,'Conclude by Rule with F(a,b) for x and d for y: Q(a)');
 command('by Rule with (z) ↦ (P(z)) for R()','Conclude by Rule with (z) ↦ (P(z)) for R(): Q(a)');
 command('by Rule with (x,y) ↦ (R(y,x))','Conclude by Rule with (x,y) ↦ (R(y,x)): Q(a)');
 command('by specialising Rule at a','Conclude by specialising Rule with a: Q(a)');
 command('by substitution in Rule','Conclude by Rule: Q(a)')
});
test('Methods use the four supported search hints',()=>{
 for(const [reason,hint] of [
   ['by substitution','application of inference'],['by modus ponens','application of inference'],
   ['by universal instantiation','application of inference'],['by reiteration','citation'],
   ['by conditional proof','closure of argument'],['by equality introduction','introduction via equality'],
   ['by modus ponens from Axiom 1.2 and Assumption 1','application of inference, Axiom 1.2, Assumption 1'],
   ['by using Lemma 1.3 and Conclusion 2','Lemma 1.3, Conclusion 2']
 ])command(reason,'Prove Q(a) by using '+hint)
});
test('Incomplete or ambiguous instructions cannot silently turn into unrestricted searches',()=>{
 for(const reason of ['by','by applying','by substituting a for x','by replacing x in Rule','by Rule with x = a and x = b','by replacing x and y by a in Rule'])
   assert.ok(read(reason,'Q(a)').error,reason)
});
