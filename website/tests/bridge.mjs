// Pipe requests from an isolated Chromium test profile into the real Worker.
import { createInterface } from 'node:readline';
import worker from '../worker/index.mjs';
import { makeEnv } from './backend-env.mjs';
const env = { ...makeEnv(), GOOGLE_CLIENT_ID: '' }; // No third-party connections in the offline browser harness.
let cookie = '';
const origin = 'https://library.test';
for await(const line of createInterface({ input: process.stdin })) {
  const {id, path, method, body} = JSON.parse(line);
  const url = new URL(path, origin);
  if (url.origin !== origin || !url.pathname.startsWith('/api/')) throw Error('Non-API request');
  const response = await worker.fetch(new Request(url,{ method, body, headers:{
    'Content-Type':'application/json', Cookie:cookie, Origin:origin
  }}),env);
  const session = response.headers.get('set-cookie');
  if (session) cookie = session.split(';')[0];
  const type = response.headers.get('Content-Type') || 'application/json';
  const payload = type.startsWith('application/zip') ?
    Buffer.from(await response.arrayBuffer()).toString('base64') : await response.text();
  console.log(JSON.stringify([id,response.status,payload,type]));
}
env.DB.close();
