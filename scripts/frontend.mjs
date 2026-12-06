import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const root = new URL('../',import.meta.url);
const rootFiles = ['.nojekyll','index.html','admin/index.html','exam.schema.json','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png'];
const publicFolders = ['assets','examples','src'];
const publicExtensions = /\.(?:css|js|json|svg|png|woff2|txt)$/;

function listFiles(directory) {
  const entries = readdirSync(new URL(directory + '/',root),{withFileTypes:true});
  return entries.flatMap(entry => {
    const path = directory + '/' + entry.name;
    if (entry.isDirectory()) return listFiles(path);
    return entry.isFile() && publicExtensions.test(entry.name) ? [path] : [];
  });
}

// Both the local server and static build use the same exact asset list.
export function frontend() {
  const files = [...rootFiles,...publicFolders.flatMap(listFiles)].sort();
  const paths = new Map(files.map(file => [file,fileURLToPath(new URL(file,root))]));
  const offlineFiles = files.filter(file => !file.startsWith('admin/') && !file.startsWith('src/admin/') &&
    !file.endsWith('.txt') && file !== '.nojekyll');
  const worker = readFileSync(new URL('./service-worker.js',import.meta.url),'utf8');
  const {version} = JSON.parse(readFileSync(new URL('package.json',root),'utf8'));
  const hash = createHash('sha256').update(worker);
  for (const file of offlineFiles) hash.update(file).update(readFileSync(paths.get(file)));
  const cache = `personal-exam-shell-${version}-${hash.digest('hex').slice(0,12)}`;
  const assets = ['./',...offlineFiles.map(file => './' + file)];
  return {paths, workerSource:`const CACHE = ${JSON.stringify(cache)};\nconst ASSETS = ${JSON.stringify(assets,null,2)};\n${worker}`};
}
