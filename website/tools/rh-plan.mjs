// Use the Lab's published parser. The caller supplies manuscript data on stdin.
import fs from 'node:fs';
import {createContext, runInContext} from 'node:vm';
const file = fs.readFileSync(new URL('../public/assets/reader-model.js',import.meta.url),'utf8');
const template = JSON.parse(file.match(/const template=(.*);/)[1]);
const modules = template.split('<script>var ADAEditorModules=')[1].split('</script>')[0];
const source = template.slice(template.indexOf('async function readPublication('))
  .split("\nwindow.addEventListener('message',async function accept")[0];
const context = createContext({TextDecoder,TextEncoder,Response,DecompressionStream,atob,btoa,Blob});
runInContext('var ADAEditorModules='+modules,context);
runInContext(source,context);
const raw = fs.readFileSync(0,'utf8');
if (/^\/\/ @(imports|use|proofs) /m.test(raw)) throw Error('Expected a standalone, explicit manuscript.');
const {counts,rows,verification} = await context.readPublication({raw,ancestors:[]},context.ADAEditorModules);
const {lines,numbers,imports,claims,unfinished,units,boolean} = verification;
if (lines.length!==numbers.length || boolean || imports.length || counts.axioms!==0 ||
    unfinished || !claims.length || claims.length!==counts.theorems ||
    claims.some(({paragraph:p})=>!p?.closed || p.unfinished)) {
  throw Error('Expected an axiom-free RH manuscript with complete proof paragraphs and no imports.');
}
const headings = claims.map(c=>[String(c.num),rows[c.index].line]);
process.stdout.write(JSON.stringify({lines,numbers,imports,claims,unfinished,units,boolean,counts,headings}));
