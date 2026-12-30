#!/usr/bin/env node
import {Vault,stage} from '../src/printbank.mjs';
const argv=process.argv.slice(2),d=argv.shift(),op=argv.shift();
try{
 if(!d||!op)throw Error('Usage: node scripts/printbank.mjs VAULT init|register|place|reserve|issue|stage|printed|hold|reactivate|status …');
 const v=new Vault(d);let r;
 if(op==='init'&&argv.length===1)r=await v.init(argv[0]);
 else if(op==='register'&&argv.length===4)r=await v.register(argv[0],{kind:argv[1],title:argv[2],filename:argv[3]});
 else if(op==='place'&&argv.length>=2&&argv.length<=4)r=await v.place(...argv);
 else if(op==='reserve'&&argv.length===2)r=await v.reserve(...argv);
 else if(op==='issue'&&argv.length===2&&argv[1]==='--confirm')r=await v.issue(argv[0],true);
 else if(op==='printed'&&argv.length===2&&argv[1]==='--confirm')r=await v.printed(argv[0],true);
 else if(op==='hold'&&argv.length===2)r=await v.hold(...argv);
 else if(op==='reactivate'&&argv.length===2&&argv[1]==='--confirm')r=await v.reactivate(argv[0],true);
 else if(op==='stage'&&argv.length===1)r=await stage(v,argv[0]);
 else if(op==='status'&&argv.length===0){const {replay}=await import('../src/printbank.mjs');const s=replay(await v.events());r={base:s.base,artifacts:[...s.artifacts.values()],prints:[...s.prints.values()]}}
 else throw Error('Unknown command or explicit confirmation missing');
 console.log(JSON.stringify(r??{saved:true},null,2));
}catch(e){console.error('PRINTBANK HOLD: '+e.message);process.exitCode=1}
