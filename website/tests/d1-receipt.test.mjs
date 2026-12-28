import assert from 'node:assert/strict';
import test from 'node:test';
import {parseD1Receipt,d1Failure} from '../tools/d1-receipt.mjs';

test('Wrangler D1 reads preserve empty results, order and literal text',()=>{
  const results=[[],[{id:'a',raw:'├ hello\n│ [text]'}]];
  const rows=results.map(results=>({success:true,results}));
  for(const padding of [0,2])assert.deepEqual(parseD1Receipt(JSON.stringify(rows,null,padding)),results);
});

test('a complete file receipt is readable after Wrangler upload progress and colour',()=>{
  const progress='\x1b[90m├\x1b[0m Checking if file needs uploading\r\n│\r\n'+
    '├ 🌀 Uploading [file].sql\n│ 🌀 Uploading complete.\n│\n';
  const results=[{'Total queries executed':45,'Rows written':55}];
  const receipt=JSON.stringify([{success:true,results,meta:{},finalBookmark:'example'}],null,2);
  assert.deepEqual(parseD1Receipt(progress+receipt),[results]);
  assert.throws(()=>parseD1Receipt(progress+receipt.slice(0,-1)),/invalid JSON/);
  assert.throws(()=>parseD1Receipt('error\n'+receipt));
  assert.throws(()=>parseD1Receipt(receipt+'\nfailed'));
});

test('missing, mixed and malformed receipts fail without printing private values',()=>{
  for(const text of ['',null,'[]','[null]','{"success":true,"results":[]}',
    '[{"success":true,"results":[]},{"success":false,"error":"PRIVATE"}]',
    '[{"success":"true","results":[]}]','[{"success":true,"results":{}}]',
    '{"error":{"notes":[{"text":"PRIVATE"}]}}','[{"PRIVATE":']) {
    assert.throws(()=>parseD1Receipt(text),err=>!err.message.includes('PRIVATE'));
  }
});

test('only transient failures and broken JSON are eligible for read retries',()=>{
  const retry=error=>d1Failure(error,'reading the edition').retryable;
  for(const text of ['fetch failed','ETIMEDOUT','ECONNRESET','SQLITE_BUSY','database is locked'])
    assert.equal(retry(Error(text)),true);
  for(const text of ['permission denied','no such table: anything','SQLITE_TOOBIG','malformed JSON','other'])
    assert.equal(retry(Error(text)),false);
  assert.throws(()=>parseD1Receipt('[{"success":true'),err=>retry(err));
  assert.throws(()=>parseD1Receipt('{"error":{"text":"service unavailable"}}'),err=>retry(err));
  assert.throws(()=>parseD1Receipt('[]'),err=>!retry(err));
  assert.throws(()=>parseD1Receipt('[{"success":false,"results":[]}]'),err=>!retry(err));
});

test('known D1 errors include the stage and safe details only',()=>{
  const stage='checking the draft';
  for(const [detail,expected] of [
    ['no such table: main.workspace_unlimited',/0017/],
    ['no such table: workspace_source_parts',/0017/],
    ['Authentication error [code: 10000]',/permissions/],
    ['getaddrinfo ENOTFOUND',/network/],['SQLITE_TOOBIG',/size limit/],
    ['CHECK constraint failed: ok=1',/safeguard/],['UNIQUE constraint failed',/conflicting/],
    ['near PRIVATE: syntax error',/SQL statement/],['fetch failed',/network/],
    ['request timed out',/timed out/],['something else',/no usable confirmation/]
  ]) {
    const error=d1Failure(Error('PRIVATE /Users/PRIVATE SELECT PRIVATE '+detail+' [code: 7500]'),stage);
    assert.match(error.message,expected);
    assert.match(error.message,/checking the draft/);
    assert.match(error.message,/Cloudflare code (7500|10000)/);
    assert.doesNotMatch(error.message,/PRIVATE|Users|SELECT/);
  }
  const msg='{"error":{"text":"no such table: workspace_source_parts PRIVATE","code":7500}}';
  assert.throws(()=>parseD1Receipt(msg),err=>{
    const failure=d1Failure(err,stage);
    assert.match(failure.message,/checking the draft.*0017.*7500/);
    assert.doesNotMatch(failure.message,/PRIVATE/);
    return true;
  });
});
