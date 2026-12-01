/** Linked-worktree lazy Skia requests use an exact canonical entry allowlist; no broader filesystem serving. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const source=fs.readFileSync(path.join(root,'apps/mobile/metro.config.js'),'utf8');
function fixture({linked=true,escape=false,missing=false}={}){
 const workspace='/fixture/workspace/integration',modules='/fixture/workspace/ala/node_modules';
 const skia=modules+'/.pnpm/skia/node_modules/@shopify/react-native-skia';
 const entry=skia+'/lib/module/web/index.js';const calls=[];
 const prior=(context,name,platform)=>{calls.push({name,platform});return {filePath:name};};
 const config={resolver:{resolveRequest:prior},server:{},transformer:{}};
 const real=(p)=>{
  if(p===workspace)return p;
  if(p.endsWith('/@shopify/react-native-skia'))return linked?skia:workspace+'/node_modules/skia';
  if(p.endsWith('/lib/module/web/index.js')){if(missing)throw new Error('missing');return escape?'/fixture/private/index.js':p;}
  if(p.includes('/node_modules'))return linked?modules:p;
  return p;
 };
 const fakeFs={realpathSync:real,lstatSync:()=>({isSymbolicLink:()=>linked}),readlinkSync:()=>modules+'/expo',statSync:()=>({isFile:()=>true})};
 const module={exports:{}};
 vm.runInNewContext(source,{module,exports:module.exports,__dirname:workspace+'/apps/mobile',require:(id)=>id==='fs'?fakeFs:id==='path'?path:id==='expo/metro-config'?{getDefaultConfig:()=>config}:null});
 return {config:module.exports,calls,entry,request:'./ala/node_modules/.pnpm/skia/node_modules/@shopify/react-native-skia/lib/module/web/index'};
}
test('maps only the observed web lazy entry to the canonical already-watched installed file',()=>{
 const f=fixture();f.config.resolver.resolveRequest({},f.request,'web');assert.equal(f.calls[0].name,f.entry);
});
test('non-web and ordinary imports retain the previous resolver',()=>{
 const f=fixture();for(const [name,platform]of[[f.request,'ios'],['@shopify/react-native-skia','web'],['./ordinary','web']]){f.config.resolver.resolveRequest({},name,platform);assert.equal(f.calls.at(-1).name,name);}
});
test('prefix collisions, traversal, escape, alternate files and suffixes are not translated',()=>{
 const f=fixture();for(const name of[f.request+'-other',f.request+'/other',f.request.replace('./ala/','./alaxy/'),f.request.replace('/.pnpm/','/../.pnpm/'),f.request.replace('/index','/other'),f.request.replace('./','../')]){f.config.resolver.resolveRequest({},name,'web');assert.equal(f.calls.at(-1).name,name);}
});
for(const option of['escape','missing'])test(`${option} installed entry retains default refusal rather than mapping`,()=>{
 const f=fixture({[option]:true});f.config.resolver.resolveRequest({},f.request,'web');assert.equal(f.calls[0].name,f.request);
});
test('unlinked installs retain their original resolver and serving configuration',()=>{
 const f=fixture({linked:false});f.config.resolver.resolveRequest({},f.request,'web');assert.equal(f.calls[0].name,f.request);assert.deepEqual(Array.from(f.config.watchFolders),['/fixture/workspace/integration']);assert.equal(f.config.server.unstable_serverRoot,undefined);
});
