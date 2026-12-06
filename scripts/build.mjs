import {copyFileSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {frontend, root} from './frontend.mjs';

const dest = new URL('dist/',root);
const {paths,workerSource} = frontend();
rmSync(dest,{recursive:true,force:true});
mkdirSync(dest,{recursive:true});
for (const [file,source] of paths) {
  const target = fileURLToPath(new URL(file,dest));
  mkdirSync(dirname(target),{recursive:true});
  copyFileSync(source,target);
}
writeFileSync(new URL('sw.js',dest),workerSource);
console.log('Static frontend built in dist/ (no backend source or credentials).');
