import {rmSync,mkdirSync,cpSync} from 'node:fs';
const root=new URL('../',import.meta.url);const dest=new URL('dist/',root);rmSync(dest,{recursive:true,force:true});mkdirSync(dest,{recursive:true});
for(const file of ['index.html','src','admin','examples','vendor','exam.schema.json','manifest.webmanifest','sw.js','icon.svg','icon-192.png','icon-512.png'])cpSync(new URL(file,root),new URL(file,dest),{recursive:true});
console.log('Static frontend built in dist/ (no backend source or credentials).');
