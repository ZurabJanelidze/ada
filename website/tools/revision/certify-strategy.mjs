// Use the same eligibility check and recording format as the hosted editor.
// Pass the actual whole-proof worker result, including economy and flags.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const editor=readFileSync(new URL('../../public/editor/index.html',import.meta.url),'utf8');
const verified=editor.match(/function verifiedResult\(r\)\{[^}]*\}/)?.[0];
const strategies=readFileSync(new URL('../editor_strategies.js',import.meta.url),'utf8');
const end=strategies.indexOf('function compactStrategy(');
if(!verified||end<0)throw Error('Unexpected editor format for search records.');
const select=vm.runInNewContext(verified+'\n'+strategies.slice(0,end)+'\nselectedStrategy');
export function selectedStrategy(result){
  return structuredClone(select(result));
}
