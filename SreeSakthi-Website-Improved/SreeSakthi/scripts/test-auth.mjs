import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker/index.js';
const database=new DatabaseSync(':memory:');
for (const file of fs.readdirSync('drizzle').sort()) database.exec(fs.readFileSync('drizzle/'+file,'utf8'));
const DB={
 prepare(query){return {bind(...args){
  const stmt=database.prepare(query);
  return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})};
 }};},
 batch(statements){return statements.map(stmt=>stmt.all());}
};
let cookie='';
async function call(path,data,as=cookie){
 const r=await worker.fetch(new Request('https://test.example'+path,{method:data?'POST':'GET',headers:{cookie:as,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined}),{DB});
 const set=r.headers.get('Set-Cookie');if(set)cookie=set.split(';')[0];
 return r;
}
const user={name:'fictional',password:'fictional password 123',confirm:'fictional password 123',role:'admin'};
assert.equal((await call('/api/register',user)).status,200);
assert.equal((await (await call('/api/info')).json()).role,'user');
for(const url of ['/admin','/planning','/api/studio'])assert.equal((await call(url)).status,403);
assert.equal((await call('/api/publish',{})).status,403);
const old=cookie;await call('/api/logout',{});assert.equal((await call('/api/versions',undefined,old)).status,401);
assert.equal((await call('/api/login',user)).status,401);
assert.equal((await call('/api/login',{...user,role:'user'})).status,200);
assert.equal((await call('/api/register',user)).status,409);
assert.equal((await call('/api/setup-admin',{...user,setupKey:'invalid'})).status,403);
const seed=database.prepare('SELECT salt,digest FROM accounts WHERE name=?').get(user.name);
database.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('administrator',seed.salt,seed.digest,'admin');
assert.equal((await call('/api/login',{...user,name:'administrator'})).status,200);
assert.equal((await call('/admin')).status,200);
assert.equal((await call('/api/studio')).status,200);
for(let i=0;i<11;i++){
 const r=await call('/api/login',{name:'missing',password:'wrong',role:'user'});
 assert.equal(r.status,i<10?401:429);
}
console.log('Worker account and authorization checks passed on isolated SQLite.');

// Isolate the Google token verifier with a generated signing key, never a real credential.
const clientId='123456-test.apps.googleusercontent.com';
assert.equal((await call('/api/google-config',{clientId})).status,200);
const adminCookie=cookie;
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);
globalThis.fetch=async url=>{assert.equal(url,'https://www.googleapis.com/oauth2/v3/certs');return Response.json({keys:[{...jwk,kid:'test-key'}]});};
async function googleTest(intent,sub,sessionCookie='',remember=false,overrides={}){
 const start=await call('/api/google-start',{intent},sessionCookie);
 assert.equal(start.status,200);const {nonce}=await start.json();
 const cookies=sessionCookie+'; '+start.headers.get('Set-Cookie').split(';')[0];
 const enc=value=>Buffer.from(JSON.stringify(value)).toString('base64url'),now=Math.floor(Date.now()/1000);
 const content=enc({alg:'RS256',kid:'test-key'})+'.'+enc({sub,iss:'https://accounts.google.com',aud:clientId,iat:now,exp:now+300,nonce,...overrides});
 const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(content));
 const payload={credential:content+'.'+Buffer.from(sig).toString('base64url'),remember};
 const response=await call('/api/google-finish',payload,cookies);
 assert.equal((await call('/api/google-finish',payload,cookies)).status,401);
 return response;
}
assert.equal((await googleTest('admin','unlinked')).status,403);
assert.equal((await googleTest('link','approved',adminCookie)).status,200);
const googleAdmin=await googleTest('admin','approved','',true);
assert.equal((await googleAdmin.json()).role,'admin');
assert.match(googleAdmin.headers.get('Set-Cookie'),/Max-Age=3600/);
assert.equal((await (await googleTest('user','new-reviewer')).json()).role,'user');
assert.equal((await googleTest('user','other','',false,{aud:'incorrect-client'})).status,401);
console.log('Signed test credentials: Google user, admin linking, role denial, wrong audience, replay rejection and one-hour session passed.');
