// Only ciphertext is sent to GitHub. Credentials are never included in app backups.
export const BACKUP_PATH='backups/moreps.enc.json';
export const BACKUP_URL=`https://github.com/melsisi/MoReps/blob/main/${BACKUP_PATH}`;
export const CONNECTION_KEY='moreps.repo-backup.v1';
const API=`https://api.github.com/repos/melsisi/MoReps`,ITERATIONS=600000,MAX_BYTES=15*1024*1024;
const encode=new TextEncoder(),decode=new TextDecoder();
export function toBase64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
function fromBase64(s){if(typeof s!=='string'||s.length>MAX_BYTES*1.4)throw new Error('Invalid or oversized encrypted backup.');return Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0));}
async function derive(password,salt,usage){if(typeof password!=='string'||password.length<12)throw new Error('Use a backup password of at least 12 characters.');const material=await crypto.subtle.importKey('raw',encode.encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITERATIONS,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,[usage]);}
export async function encryptJSON(value,password){const plain=encode.encode(JSON.stringify(value));if(plain.length>10*1024*1024)throw new Error('Backup exceeds 10 MB. Export a local copy instead.');const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await derive(password,salt,'encrypt');const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encode.encode('MoReps backup v1')},key,plain);return {format:'moreps-encrypted-backup',version:1,kdf:'PBKDF2-SHA256',iterations:ITERATIONS,salt:toBase64(salt),iv:toBase64(iv),ciphertext:toBase64(new Uint8Array(ciphertext))};}
export async function decryptJSON(envelope,password){
  if(!envelope||envelope.format!=='moreps-encrypted-backup'||envelope.version!==1||envelope.kdf!=='PBKDF2-SHA256'||envelope.iterations!==ITERATIONS)throw new Error('This is not a supported encrypted MoReps backup.');
  const salt=fromBase64(envelope.salt),iv=fromBase64(envelope.iv),ciphertext=fromBase64(envelope.ciphertext);if(salt.length!==16||iv.length!==12||ciphertext.length<16)throw new Error('Invalid encrypted backup.');
  const key=await derive(password,salt,'decrypt');try{return JSON.parse(decode.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:encode.encode('MoReps backup v1')},key,ciphertext)));}catch{throw new Error('Wrong backup password, or the encrypted file was damaged.');}
}
async function request(path,token,{method='GET',body}={},fetcher=fetch){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);try{const r=await fetcher(API+path,{method,signal:controller.signal,cache:'no-store',credentials:'omit',headers:{Accept:'application/vnd.github+json',Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});if(r.status===404&&method==='GET')return null;if(r.status===409||r.status===422)throw new Error('The repo file changed or this write conflicts. Reload the repo backup before trying again.');if(!r.ok)throw new Error(r.status===401||r.status===403?'GitHub denied access. Check the token, expiration, and Contents read/write permission for MoReps.':`GitHub request failed (${r.status}). Local data is still saved.`);return await r.json();}catch(e){if(e.name==='AbortError')throw new Error('GitHub timed out. Local data is still saved; try again online.');throw e;}finally{clearTimeout(timer);}}
export async function readRepoBackup(token,fetcher=fetch){
 const meta=await request(`/contents/${BACKUP_PATH}?ref=main`,token,{},fetcher);if(!meta)return null;
 if(meta.type!=='file'||!/^[a-f0-9]{40,64}$/.test(meta.sha)||meta.size>MAX_BYTES)throw new Error('Unexpected or oversized repo backup file.');
 let content=meta.content;if(!content||meta.encoding!=='base64'){const blob=await request(`/git/blobs/${meta.sha}`,token,{},fetcher);if(!blob||blob.encoding!=='base64'||blob.sha!==meta.sha)throw new Error('Could not read this backup version.');content=blob.content;}
 try{return {sha:meta.sha,envelope:JSON.parse(decode.decode(fromBase64(content))) };}catch{throw new Error('The repo file is not a readable encrypted backup.');}
}
export async function writeRepoBackup(token,envelope,expectedSha,fetcher=fetch){
 const remote=await readRepoBackup(token,fetcher);if((remote?.sha||null)!==(expectedSha||null))throw new Error('A different repo backup exists. Restore or explicitly review replacing it first.');
 const result=await request(`/contents/${BACKUP_PATH}`,token,{method:'PUT',body:{message:'Update encrypted MoReps backup',branch:'main',content:toBase64(encode.encode(JSON.stringify(envelope,null,2))),...(remote?{sha:remote.sha}:{})}},fetcher);
 if(!result?.content?.sha)throw new Error('GitHub did not confirm the backup. Check the repo before retrying.');return result.content.sha;
}
