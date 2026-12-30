/* SIA Printbank 001: immutable edition and print ledger, checked local staging.
 * No uploads, remote fetch, live deployment, or arbitrary package execution. */
import {randomBytes,createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readFile,writeFile,copyFile,mkdir,stat,rename,open,lstat,mkdtemp,rm} from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {addPacket,validateRegistry,resolvePacket,repointAsset,LINKBANK_SCHEMA} from './linkbank.mjs';
import {SERIAL,HASH,PRINT_SCHEMA,baseUrl,artifactId,locationUrl,locationKey,resolvePrint,isR2Location} from '../site/p/print-resolver.mjs';
const MAX=512*1024*1024,MAX_EVENTS=30000;
const check=(x,m)=>{if(!x)throw Error(m)};
const canon=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canon).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canon(x[k])).join(',')+'}';
const dig=x=>createHash('sha256').update(canon(x)).digest('hex');
const time=t=>{check(typeof t==='string'&&new Date(t).toISOString()===t,'Invalid UTC timestamp');return t};
const exact=(d,keys)=>check(d&&typeof d==='object'&&!Array.isArray(d)&&Object.keys(d).length===keys.length&&keys.every(k=>Object.hasOwn(d,k)),'Unexpected or missing event fields');
const text=(s,n)=>{check(typeof s==='string'&&s.trim()&&s.length<=n,'Invalid text');return s};
const mimeFor=(name,kind)=>{
 check(/^[A-Za-z0-9][A-Za-z0-9._-]{0,100}$/.test(name)&&!name.includes('..'),'Use a safe download filename');
 const ext=path.extname(name).toLowerCase(),m={'.mp3':'audio/mpeg','.wav':'audio/wav','.pdf':'application/pdf','.epub':'application/epub+zip','.zip':'application/zip','.exe':'application/octet-stream','.msi':'application/octet-stream','.txt':'text/plain'}[ext];
 check(m&&['music','book','software','other'].includes(kind),'Unsupported artifact kind or extension');
 check(kind==='other'||(kind==='music'&&m.startsWith('audio/'))||(kind==='book'&&['.pdf','.epub','.txt'].includes(ext))||(kind==='software'&&['.zip','.exe','.msi'].includes(ext)),'Artifact kind/extension mismatch');return m;
};
const eq=(a,b)=>canon(a)===canon(b);
const state0=()=>({base:null,artifacts:new Map(),prints:new Map(),events:[]});
export function replay(events){
 check(Array.isArray(events)&&events.length<=MAX_EVENTS,'Ledger bounds');
 let s=state0(),prev='0'.repeat(64),last='';
 for(const e of events){
  check(e&&e.prev===prev&&e.id===dig({prev:e.prev,at:e.at,type:e.type,data:e.data})&&Object.keys(e).length===5,'Ledger integrity failed');time(e.at);check(e.at>=last,'Reversed events');last=e.at;
  const d=e.data;
  switch(e.type){
   case 'bind-base':exact(d,['base']);check(s.base===null,'Base immutable');s.base=baseUrl(d.base).href;break;
   case 'register':{
    exact(d,['id','kind','title','filename','mime','sha256','bytes']);check(s.base&&HASH.test(d.sha256)&&d.id===artifactId(d.sha256)&&!s.artifacts.has(d.id),'Artifact identity already assigned');text(d.title,160);
    check(d.mime===mimeFor(d.filename,d.kind)&&Number.isSafeInteger(d.bytes)&&d.bytes>=0&&d.bytes<=MAX,'Invalid file metadata');
    s.artifacts.set(d.id,{...d,status:'held',locations:[]});break;}
   case 'place':{
    exact(d,['assetId','sha256','bytes','key','reason','verified']);const a=s.artifacts.get(d.assetId);check(a&&d.sha256===a.sha256&&d.bytes===a.bytes,'Different bytes cannot be a relocation');
    locationKey(d.key,a.sha256);check(!isR2Location(d.key),'Use verified R2 placement event');check(a.locations.length<100&&!a.locations.some(x=>x.key===d.key),'Duplicate or excessive locations');
    check(d.verified==='local-staged-bytes','Unverified placement');check(!a.locations.length||e.at>a.locations.at(-1).since,'Location times must advance');
    a.locations.push({key:d.key,since:e.at,reason:text(d.reason,240)});break;}
   case 'place-r2':{
    exact(d,['assetId','sha256','bytes','key','reason','verified','etag','trackId','observedAt']);
    const a=s.artifacts.get(d.assetId);check(a&&a.kind==='music'&&a.mime==='audio/mpeg'&&d.sha256===a.sha256&&d.bytes===a.bytes,'Different or non-music bytes');
    check(d.verified==='local-source-and-published-r2-head-match'&&/^[a-f0-9]{32}$/.test(d.etag)&&d.key==='r2-public/'+d.trackId+'/'+a.sha256+'.mp3'&&isR2Location(d.key),'Unverified R2 placement');
    locationKey(d.key,a.sha256);time(d.observedAt);check(d.observedAt<=e.at,'Future observation');check(a.locations.length<100&&!a.locations.some(x=>x.key===d.key),'Duplicate or excessive locations');
    check(!a.locations.length||e.at>a.locations.at(-1).since,'Location times must advance');
    a.locations.push({key:d.key,since:e.at,reason:text(d.reason,240)});break;}
   case 'reserve':{
    exact(d,['id','assetId','edition']);check(SERIAL.test(d.id)&&!s.prints.has(d.id)&&s.artifacts.has(d.assetId),'Unknown or reused print serial');
    s.prints.set(d.id,{id:d.id,assetId:d.assetId,edition:text(d.edition,80),state:'reserved',printed:false});break;}
   case 'issue':{
    exact(d,['id','intent']);const p=s.prints.get(d.id),a=p&&s.artifacts.get(p.assetId);check(p?.state==='reserved'&&a?.locations.length,'No verified staged edition');
    check(d.intent==='publish-selected-edition','Explicit selected publication required');check(a.status!=='held'||![...s.prints.values()].some(x=>x.assetId===a.id&&x.state==='issued'),'Held edition needs explicit reactivation');p.state='issued';a.status='active';break;}
   case 'printed':{
    exact(d,['id','report']);const p=s.prints.get(d.id);check(p?.state==='issued'&&!p.printed&&d.report==='owner-reported-printed','Need an issued serial and distinct physical report');p.printed=true;break;}
   case 'hold':{
    exact(d,['assetId','reason']);const a=s.artifacts.get(d.assetId);check(a&&d.reason,'Unknown hold');a.status='held';break;}
   case 'reactivate':{
    exact(d,['assetId','intent']);const a=s.artifacts.get(d.assetId);check(a?.locations.length&&d.intent==='publish-selected-edition','Need verified placement and local permission');a.status='active';break;}
   default:throw Error('Unknown ledger event');
  }
  prev=e.id;s.events.push(e);
 }
 return s;
}
function append(events,type,data,at=new Date().toISOString()){
 let prev=events.at(-1)?.id||'0'.repeat(64),body={prev,at,type,data},e={...body,id:dig(body)};
 const next=[...events,e];replay(next);return next;
}
export async function hashFile(file){
 const a=await lstat(file);check(a.isFile()&&!a.isSymbolicLink()&&a.size<=MAX,'Select a bounded regular local file');
 let h=createHash('sha256'),bytes=0;for await(const b of createReadStream(file)){bytes+=b.length;check(bytes<=MAX,'File grew past bound');h.update(b)}
 const z=await lstat(file);check(a.ino===z.ino&&a.size===z.size&&a.mtimeMs===z.mtimeMs&&bytes===z.size,'File changed during hash');
 return {sha256:h.digest('hex'),bytes};
}
export async function copyVerified(from,to,expected){
 await mkdir(path.dirname(to),{recursive:true});
 try{await copyFile(from,to,constants.COPYFILE_EXCL)}catch(e){if(e.code!=='EEXIST')throw e}
 check(eq(await hashFile(to),expected),'Staged bytes differ');
}
export class Vault{
 constructor(dir){this.dir=path.resolve(dir);this.log=path.join(this.dir,'print-ledger.json');this.objects=path.join(this.dir,'objects')}
 async events(){try{return JSON.parse(await readFile(this.log,'utf8'))}catch(e){if(e.code==='ENOENT')return [];throw e}}
 async withLock(fn){
  await mkdir(this.dir,{recursive:true});const l=path.join(this.dir,'.lock');const f=await open(l,'wx');
  try{return await fn(await this.events())}finally{await f.close();await (await import('node:fs/promises')).unlink(l)}
 }
 async commit(events){replay(events);const t=this.log+'.'+randomBytes(8).toString('hex')+'.tmp';await writeFile(t,JSON.stringify(events,null,2)+'\n',{flag:'wx'});await rename(t,this.log)}
 object(hash){check(HASH.test(hash),'Invalid digest');return path.join(this.objects,hash)}
 async init(base){return this.withLock(async e=>{let n=append(e,'bind-base',{base:baseUrl(base).href});await this.commit(n);return replay(n).base})}
 async register(file,{kind,title,filename}){
  return this.withLock(async e=>{const s=replay(e);check(s.base,'Initialize vault first');let h=await hashFile(file),id=artifactId(h.sha256),data={id,kind,title:text(title,160),filename,mime:mimeFor(filename,kind),...h};
   const old=s.artifacts.get(id);if(old){check(eq(data,Object.fromEntries(Object.keys(data).map(k=>[k,old[k]]))),'Existing artifact id cannot change metadata');await copyVerified(file,this.object(h.sha256),h);return data}
   await copyVerified(file,this.object(h.sha256),h);await this.commit(append(e,'register',data));return data})
 }
 async place(id,carrier,partition='primary',reason='Staged verified edition'){
  return this.withLock(async e=>{const a=replay(e).artifacts.get(id);check(a,'Unknown artifact');let h=await hashFile(carrier);check(h.sha256===a.sha256&&h.bytes===a.bytes,'Different bytes cannot be a relocation');
   await copyVerified(carrier,this.object(a.sha256),h);let key='printstore/'+partition+'/'+a.sha256+'/'+a.filename;locationKey(key,a.sha256);
   const n=append(e,'place',{assetId:id,...h,key,reason,verified:'local-staged-bytes'});await this.commit(n);return {id,key}})
 }
 // The operator supplies an independently observed published catalog row and
 // a HEAD receipt. No remote music bytes are fetched by this adapter.
 async placeR2(id,carrier,row,head,reason='Published HUMKIN R2, size and ETag match'){
  return this.withLock(async e=>{
   const a=replay(e).artifacts.get(id);check(a&&a.kind==='music'&&a.mime==='audio/mpeg','Only MP3 song editions');
   const h=await hashFile(carrier);check(h.sha256===a.sha256&&h.bytes===a.bytes,'Different original bytes');
   check(row&&row.enabled===true&&typeof row.published_at==='string'&&Number.isFinite(Date.parse(row.published_at))&&Date.parse(row.published_at)<=Date.now()&&row.storage_provider==='r2'&&row.sha256===h.sha256&&Number(row.bytes)===h.bytes,'Published catalog mismatch');
   const key='r2-public/'+row.id+'/'+h.sha256+'.mp3';
   check(isR2Location(key)&&row.r2_object_key==='tracks/'+row.id+'/'+h.sha256+'.mp3','Not the content-addressed HUMKIN record');
   const url=locationUrl(replay(e).base,key,h.sha256);
   const md5=createHash('md5');for await(const chunk of createReadStream(carrier))md5.update(chunk);
   const etag=md5.digest('hex');check(eq(await hashFile(carrier),h),'Source changed during HEAD comparison');
   check(head&&head.url===url&&head.status===200&&head.bytes===h.bytes&&head.etag==='"'+etag+'"'&&head.mime==='audio/mpeg','R2 HEAD receipt mismatch');
   time(head.observedAt);check(Date.now()-Date.parse(head.observedAt)<60*60*1000&&Date.parse(head.observedAt)<=Date.now(),'R2 observation stale');
   await copyVerified(carrier,this.object(a.sha256),h);
   const n=append(e,'place-r2',{assetId:id,...h,key,reason,verified:'local-source-and-published-r2-head-match',etag,trackId:row.id,observedAt:head.observedAt});
   await this.commit(n);return {id,key,url,etag};
  })
 }
 async reserve(id,edition,serial='print-'+randomBytes(12).toString('hex')){
  return this.withLock(async e=>{const n=append(e,'reserve',{assetId:id,edition,id:serial});await this.commit(n);return replay(n).prints.get(serial)})
 }
 async issue(id,confirm){check(confirm===true,'Select exact edition for publication staging');return this.withLock(async e=>{
   let s=replay(e),p=s.prints.get(id),a=p&&s.artifacts.get(p.assetId);check(a,'Unknown print');
   check(eq(await hashFile(this.object(a.sha256)),{sha256:a.sha256,bytes:a.bytes}),'Stored bytes changed');
   let n=append(e,'issue',{id,intent:'publish-selected-edition'});await this.commit(n);return replay(n).prints.get(id)})}
 async printed(id,confirm){check(confirm===true,'Owner report required');return this.withLock(async e=>{let n=append(e,'printed',{id,report:'owner-reported-printed'});await this.commit(n);return replay(n).prints.get(id)})}
 async hold(id,reason){return this.withLock(async e=>{let n=append(e,'hold',{assetId:id,reason:text(reason,240)});await this.commit(n)})}
 async reactivate(id,confirm){check(confirm===true,'Select exact edition');return this.withLock(async e=>{let a=replay(e).artifacts.get(id);check(a&&eq(await hashFile(this.object(a.sha256)),{sha256:a.sha256,bytes:a.bytes}),'Source bytes unavailable');await this.commit(append(e,'reactivate',{assetId:id,intent:'publish-selected-edition'}))})}
}
export function publicRegistry(events){
 const s=replay(events);check(s.base,'Uninitialized');let links={schema:LINKBANK_SCHEMA,assets:[],packets:[]},artifacts=[],prints=[];
 for(const p of s.prints.values()){if(p.state!=='issued')continue;const a=s.artifacts.get(p.assetId);
   if(!artifacts.some(x=>x.id===a.id)){
    let old=a.locations[0];let asset={id:a.id,type:a.kind==='music'?'music':'other',title:a.title,status:a.status,locations:[{url:locationUrl(s.base,old.key,a.sha256),since:old.since,reason:old.reason}]};
    links.assets.push(asset);validateRegistry(links);
    for(const l of a.locations.slice(1))links=repointAsset(links,a.id,locationUrl(s.base,l.key,a.sha256),l.since,l.reason);
    artifacts.push({id:a.id,kind:a.kind,title:a.title,filename:a.filename,mime:a.mime,sha256:a.sha256,bytes:a.bytes,status:a.status,location:a.status==='active'?a.locations.at(-1).key:null});
   }
   links=addPacket(links,{id:p.id,title:a.title,note:'Exact edition; no account required.',items:[{asset_id:a.id}]});
   prints.push({id:p.id,assetId:a.id,edition:p.edition});
 }
 let reg={schema:PRINT_SCHEMA,base:s.base,links,artifacts,prints};for(const p of prints)resolvePrint(reg,p.id);return reg;
}
export async function stage(vault,out){
 const events=await vault.events(),reg=publicRegistry(events);out=path.resolve(out);
 const base=baseUrl(reg.base);check(base.pathname==='/p/','This static staging adapter expects /p/ at the origin root');
 const checkAbsent=async()=>{try{await lstat(out);throw Error('Release output must be new')}catch(e){if(e.code!=='ENOENT')throw e}};
 await checkAbsent();const temp=await mkdtemp(path.join(path.dirname(out),'.print-stage-'));
 try{
  for(const a of reg.artifacts){if(a.status==='active'){const expected={sha256:a.sha256,bytes:a.bytes};check(eq(await hashFile(vault.object(a.sha256)),expected),'Staged bytes differ');if(!isR2Location(a.location))await copyVerified(vault.object(a.sha256),path.join(temp,a.location),expected)}}
  await mkdir(path.join(temp,'p'));const site=new URL('../site/p/',import.meta.url);
  for(const name of ['index.html','print-resolver.mjs','linkbank-native.mjs'])await copyFile(new URL(name,site),path.join(temp,'p',name),constants.COPYFILE_EXCL);
  await writeFile(path.join(temp,'print-registry.json'),JSON.stringify(reg,null,2)+'\n',{flag:'wx'});
  // Keep first-generation surprise packet separate and unchanged.
  await copyFile(new URL('../site/registry.json',import.meta.url),path.join(temp,'registry.json'),constants.COPYFILE_EXCL);
  await checkAbsent();await rename(temp,out);
  return {prints:reg.prints.length,artifacts:reg.artifacts.length,status:'STAGED_NOT_DEPLOYED',base:reg.base};
 }finally{await rm(temp,{recursive:true,force:true})}
}
