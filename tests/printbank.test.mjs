import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';
import {createServer} from 'node:http';
import {Vault,replay,stage,publicRegistry,hashFile} from '../src/printbank.mjs';
import {resolvePrint} from '../site/p/print-resolver.mjs';
const BASE='https://humkin.abundent.org/p/';
async function specimen(fn){const root=await mkdtemp(path.join(os.tmpdir(),'printbank-'));try{const v=new Vault(path.join(root,'vault'));await v.init(BASE);const a=path.join(root,'first.txt');await writeFile(a,'A distinct Static edition\n');const meta=await v.register(a,{kind:'other',title:'A little printed work',filename:'first.txt'});await fn({root,v,a,meta})}finally{await rm(root,{recursive:true,force:true})}}
test('two individually reserved physical copies, no address until issued',()=>specimen(async({v,a,meta})=>{
 const p=await v.reserve(meta.id,'First edition, copy one'),q=await v.reserve(meta.id,'First edition, copy two');
 assert.notEqual(p.id,q.id);assert.equal(publicRegistry(await v.events()).prints.length,0);
 await assert.rejects(()=>v.issue(p.id,true),/No verified staged/);
 await v.place(meta.id,a);
 await assert.rejects(()=>v.issue(p.id,false),/Select exact/);
 await v.issue(p.id,true);await v.issue(q.id,true);let r=publicRegistry(await v.events());
 assert.equal(resolvePrint(r,p.id).sha256,resolvePrint(r,q.id).sha256);assert.notEqual(p.id,q.id);
 assert.equal(replay(await v.events()).prints.get(p.id).printed,false);
 await v.printed(p.id,true);assert.equal(replay(await v.events()).prints.get(p.id).printed,true);
 await assert.rejects(()=>v.printed(p.id,true));
 await assert.rejects(()=>v.reserve(meta.id,'Reuse prohibited',p.id));
}));
test('exact relocation and durable tombstone, never silently replace',()=>specimen(async({root,v,a,meta})=>{
 const p=await v.reserve(meta.id,'Edition 1');await v.place(meta.id,a);await v.issue(p.id,true);
 const old=resolvePrint(publicRegistry(await v.events()),p.id);
 const b=path.join(root,'altered.txt');await writeFile(b,'Different edition');
 await assert.rejects(()=>v.place(meta.id,b,'bad'),/Different bytes/);
 await new Promise(r=>setTimeout(r,5));await v.place(meta.id,a,'migration','Moved storage');
 const next=resolvePrint(publicRegistry(await v.events()),p.id);assert.equal(next.id,old.id);assert.equal(next.sha256,old.sha256);assert.notEqual(next.url,old.url);
 await v.hold(meta.id,'Unavailable');const held=resolvePrint(publicRegistry(await v.events()),p.id);
 assert.equal(held.status,'HELD');assert.equal(held.url,undefined);
 const heldCopy=await v.reserve(meta.id,'Copy while held');await assert.rejects(()=>v.issue(heldCopy.id,true),/explicit reactivation/);
 await v.reactivate(meta.id,true);assert.equal(resolvePrint(publicRegistry(await v.events()),p.id).sha256,old.sha256);
 const descendant=await v.register(b,{kind:'other',title:'Different edition',filename:'first.txt'});assert.notEqual(descendant.id,meta.id);
 assert.equal(resolvePrint(publicRegistry(await v.events()),p.id).sha256,old.sha256);
}));
test('first-party book and software package exact types, no execution',()=>specimen(async({root,v})=>{
 // Restricted test bytes with known magic, not actual installable package.
 const pdf=path.join(root,'draft.pdf'),zip=path.join(root,'source.zip');await writeFile(pdf,'%PDF-1.4\nfixture');await writeFile(zip,Buffer.from('PK\x03\x04fixture','binary'));
 const b=await v.register(pdf,{kind:'book',title:'Example book fixture',filename:'book.pdf'}),s=await v.register(zip,{kind:'software',title:'Package fixture',filename:'tool.zip'});
 await v.place(b.id,pdf);await v.place(s.id,zip);
 const p=await v.reserve(b.id,'1'),q=await v.reserve(s.id,'1');await v.issue(p.id,true);await v.issue(q.id,true);
 let pub=publicRegistry(await v.events());assert.equal(resolvePrint(pub,p.id).mime,'application/pdf');assert.equal(resolvePrint(pub,q.id).mime,'application/zip');
 await assert.rejects(()=>v.register(pdf,{kind:'music',title:'Wrong',filename:'book.pdf'}));
}));
test('tamper, unsafe or inconsistent route refuses',()=>specimen(async({v,a,meta,root})=>{
 await assert.rejects(()=>v.place(meta.id,a,'../escape'));
 await v.place(meta.id,a);const p=await v.reserve(meta.id,'1');await v.issue(p.id,true);
 const reg=publicRegistry(await v.events());assert.equal(resolvePrint(reg,'print-'+'0'.repeat(24)).status,'UNKNOWN');
 let bad=structuredClone(reg);bad.artifacts[0].location='printstore/main/'+'0'.repeat(64)+'/first.txt';assert.throws(()=>resolvePrint(bad,p.id));
 bad=structuredClone(reg);bad.prints.push(bad.prints[0]);assert.throws(()=>resolvePrint(bad,p.id));
 let e=await v.events();e[1].data.title='changed';assert.throws(()=>replay(e));
 await writeFile(v.object(meta.sha256),'corruption');
 await assert.rejects(()=>stage(v,path.join(root,'staging')),/Staged bytes differ/);
}));
test('actual local HTTP bytes before and after staged location migration, stable serial and cold export',()=>specimen(async({v,a,meta,root})=>{
 await v.place(meta.id,a);const p=await v.reserve(meta.id,'1');await v.issue(p.id,true);
 let dir=path.join(root,'one');await stage(v,dir);
 const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const file=path.join(dir,u.pathname);if(!file.startsWith(dir+path.sep))throw Error();res.end(await readFile(file))}catch{res.statusCode=404;res.end('held')}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const host='http://127.0.0.1:'+server.address().port;
  const first=resolvePrint(JSON.parse(await(await fetch(host+'/print-registry.json')).text()),p.id);
  const b1=Buffer.from(await(await fetch(host+first.path)).arrayBuffer());
  assert.deepEqual(b1,await readFile(a));
  await new Promise(r=>setTimeout(r,5));await v.place(meta.id,a,'second','Moved exact bytes');
  dir=path.join(root,'two');await stage(new Vault(v.dir),dir);
  const second=resolvePrint(JSON.parse(await(await fetch(host+'/print-registry.json')).text()),p.id);
  const b2=Buffer.from(await(await fetch(host+second.path)).arrayBuffer());assert.deepEqual(b2,b1);assert.equal(first.sha256,second.sha256);assert.notEqual(first.path,second.path);
  await rm(v.dir,{recursive:true,force:true});
  const cold=resolvePrint(JSON.parse(await(await fetch(host+'/print-registry.json')).text()),p.id);
  assert.deepEqual(Buffer.from(await(await fetch(host+cold.path)).arrayBuffer()),b1);
 }finally{await new Promise(r=>server.close(r))}
}));
test('native Linkbank browser mirror is byte-identical and old route remains',async()=>{
 assert.deepEqual(await readFile(new URL('../src/linkbank.mjs',import.meta.url)),await readFile(new URL('../site/p/linkbank-native.mjs',import.meta.url)));
 assert.match(await readFile(new URL('../site/p/index.html',import.meta.url),'utf8'),/fetch\('\.\.\/registry\.json'/);
});
test('R2 song publication requires matching local source, published catalog and HEAD; no arbitrary URL or remote fetch',()=>specimen(async({root,v})=>{
 const {createHash}=await import('node:crypto');
 const f=path.join(root,'fixture.mp3');await writeFile(f,'Synthetic non-audio body, never distributed.');
 const a=await v.register(f,{kind:'music',title:'Fictional song',filename:'fixture.mp3'});
 const trackId='11111111-1111-4111-8111-111111111111',row={id:trackId,sha256:a.sha256,bytes:a.bytes,enabled:true,published_at:new Date().toISOString(),storage_provider:'r2',r2_object_key:'tracks/'+trackId+'/'+a.sha256+'.mp3'};
 const url='https://media.abundent.org/'+row.r2_object_key,head={url,status:200,bytes:a.bytes,etag:'"'+createHash('md5').update(await readFile(f)).digest('hex')+'"',mime:'audio/mpeg',observedAt:new Date().toISOString()};
 const p=await v.reserve(a.id,'First');
 await assert.rejects(()=>v.placeR2(a.id,f,{...row,enabled:false},head),/Published catalog mismatch/);
 await assert.rejects(()=>v.placeR2(a.id,f,row,{...head,etag:'"wrong"'}),/HEAD receipt mismatch/);
 await assert.rejects(()=>v.placeR2(a.id,f,row,{...head,url:'https://evil.example/file.mp3'}),/HEAD receipt mismatch/);
 await assert.rejects(()=>v.placeR2(a.id,f,{...row,r2_object_key:'arbitrary.mp3'},head),/content-addressed/);
 await v.placeR2(a.id,f,row,head);await v.issue(p.id,true);
 const r=publicRegistry(await v.events()),out=resolvePrint(r,p.id);
 assert.equal(out.provider,'humkin-r2');assert.equal(out.url,url);assert.equal(out.sha256,a.sha256);
 const dir=path.join(root,'r2-stage');await stage(v,dir);
 await assert.rejects(()=>readFile(path.join(dir,'r2-public',trackId,a.sha256+'.mp3')));
 const modified=structuredClone(r);modified.artifacts[0].location='r2-public/'+trackId+'/'+'0'.repeat(64)+'.mp3';
 assert.throws(()=>resolvePrint(modified,p.id));await v.hold(a.id,'Test hold');
 assert.equal(resolvePrint(publicRegistry(await v.events()),p.id).status,'HELD');
}));
