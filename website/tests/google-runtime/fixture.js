// Offline issuer and public-key endpoint. All network requests route here.
let pair;
const alg='RSASSA-PKCS1-v1_5';
const encode=s=>btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
export default {async fetch(request){
 if (!pair) pair = await crypto.subtle.generateKey({name:alg, modulusLength:2048, publicExponent:Uint8Array.of(1,0,1), hash:'SHA-256'},true,['sign','verify']);
 if (request.url==='https://www.googleapis.com/oauth2/v3/certs') {
  const key={...await crypto.subtle.exportKey('jwk',pair.publicKey),alg:'RS256',kid:'fixture',use:'sig'};
  return Response.json({keys:[key]},{headers:{'cache-control':'public,max-age=600'}});
 }
 if (request.url!=='https://fixture.invalid/issue') throw Error('Unexpected request');
 const {clientId,nonce}=await request.json();
 const time = Math.floor(Date.now()/1000);
 const head=encode(JSON.stringify({alg:'RS256',kid:'fixture'}));
 const body=encode(JSON.stringify({iss:'https://accounts.google.com',sub:'fixture-01',aud:clientId,nonce,iat:time-1,exp:time+3600}));
 const signature=await crypto.subtle.sign(alg,pair.privateKey,new TextEncoder().encode(head+'.'+body));
 return new Response(head+'.'+body+'.'+encode(String.fromCharCode(...new Uint8Array(signature))));
}};
