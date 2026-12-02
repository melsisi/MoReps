import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {encryptJSON,decryptJSON,readRepoBackup,writeRepoBackup,toBase64,BACKUP_PATH} from '../repo-backup.mjs';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const password='a long test password',sha='a'.repeat(40),nextSha='b'.repeat(40);
const response=(status,body)=>({status,ok:status>=200&&status<300,json:async()=>body});
test('Encrypted backups round-trip Unicode health data without plaintext or credentials',async()=>{
 const data={savedAt:'2026-12-02',state:{pulseLogs:[{bpm:123}],name:'Mo ♥'}};
 const envelope=await encryptJSON(data,password);assert.ok(!JSON.stringify(envelope).includes('pulseLogs'));assert.ok(!JSON.stringify(envelope).includes(password));assert.deepEqual(await decryptJSON(envelope,password),data);
 await assert.rejects(decryptJSON(envelope,'wrong test password'));await assert.rejects(encryptJSON(data,'short'));
 const changed={...envelope,ciphertext:(envelope.ciphertext[0]==='A'?'B':'A')+envelope.ciphertext.slice(1)};await assert.rejects(decryptJSON(changed,password));
 const again=await encryptJSON(data,password);assert.notEqual(again.ciphertext,envelope.ciphertext);
});
test('Repo writes use one fixed file, only ciphertext, and the current SHA',async()=>{
 const envelope=await encryptJSON({state:{sessions:[]}},password),calls=[];
 const fetcher=async(url,options)=>{calls.push({url,options});return options.method==='GET'?response(200,{type:'file',sha,size:100,encoding:'base64',content:toBase64(new TextEncoder().encode(JSON.stringify(envelope)))}):response(200,{content:{sha:nextSha}});};
 assert.equal(await writeRepoBackup('test-token',envelope,sha,fetcher),nextSha);
 const body=JSON.parse(calls[1].options.body);assert.ok(calls.every(c=>c.url.includes('/'+BACKUP_PATH)));assert.equal(body.sha,sha);assert.equal(body.branch,'main');assert.ok(!calls[1].options.body.includes('test-token'));assert.ok(!calls[1].options.body.includes('sessions'));
});
test('Another device cannot be overwritten without reviewing its version',async()=>{
 const envelope=await encryptJSON({},password);let writes=0;
 const fetcher=async(url,o)=>{if(o.method==='PUT')writes++;return response(200,{type:'file',sha:nextSha,size:100,encoding:'base64',content:toBase64(new TextEncoder().encode(JSON.stringify(envelope)))});};
 await assert.rejects(writeRepoBackup('test-token',envelope,sha,fetcher),/different repo backup/);assert.equal(writes,0);
});
test('A missing file can be created; auth failures and unexpected files do not upload',async()=>{
 const envelope=await encryptJSON({},password);let body;
 const created=await writeRepoBackup('test-token',envelope,null,async(url,o)=>{if(o.method==='GET')return response(404);body=JSON.parse(o.body);return response(201,{content:{sha}});});assert.equal(created,sha);assert.equal(body.sha,undefined);
 await assert.rejects(readRepoBackup('bad',async()=>response(403)),/denied/);
 await assert.rejects(readRepoBackup('test',async()=>response(200,{type:'dir',sha,size:100})),/Unexpected/);
});
