import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {makeZip} from '../worker/zip.mjs';
import {readZip} from './zip-helper.mjs';

const file = (name,text='') => ({name,bytes:new TextEncoder().encode(text)});
const parent = [file('ada.py'),file('Logic_v1.py','# α ∈ β\n'.repeat(10000))];
const child = file('Sets_v2.py','from Logic_v1 import theory\n');

test('deterministic archive has every file in order and passes Python zipfile checks', async()=>{
  const files = [...parent,child,file('README.txt','python3 Sets_v2.py')];
  const zip = await makeZip(files);
  assert.deepEqual(await makeZip(files),zip);
  const entries = readZip(zip);
  assert.deepEqual(entries.map(e=>e.name),files.map(f=>f.name));
  assert.deepEqual(entries.map(e=>e.size),files.map(f=>f.bytes.length));
  const result = spawnSync(process.env.ADA_PYTHON || 'python3',['-I','-B','-c',`
from io import BytesIO
from sys import stdin
from zipfile import ZipFile, ZIP_DEFLATED
with ZipFile(BytesIO(stdin.buffer.read())) as z:
    assert z.testzip() is None
    assert z.namelist() == ['ada.py','Logic_v1.py','Sets_v2.py','README.txt']
    assert all(info.compress_type == ZIP_DEFLATED for info in z.infolist())
    assert z.read('ada.py') == b''
    assert z.read('Logic_v1.py').decode() == '# α ∈ β\\n'*10000
    assert z.read('Sets_v2.py') == b'from Logic_v1 import theory\\n'
    assert z.read('README.txt') == b'python3 Sets_v2.py'
`], {input:zip,encoding:'utf8'});
  assert.equal(result.status,0,result.error?.message || result.stderr);
});

test('reject unsafe names, collisions, oversized or malformed entries', async()=>{
  for (const bad of ['../a.py','dir/a.py','a\\b.py','a.py\n','Á.py','a.py\0','NUL.py','a'.repeat(191)+'.py'])
    await assert.rejects(makeZip([file(bad)]));
  await assert.rejects(makeZip([...parent,file('ADA.py')]));
  await assert.rejects(makeZip([]));
  await assert.rejects(makeZip(Array.from({length:65},(_,i)=>file('P'+i+'.py'))));
  await assert.rejects(makeZip([{name:'a.py',bytes:[]}]));
  await assert.rejects(makeZip(readZip(await makeZip(parent))));
  const bytes = new Uint8Array(1024*1024+1);
  await assert.rejects(makeZip(Array.from({length:64},(_,i)=>({name:'P'+i+'.py',bytes}))));
});
