import {randomUUID} from 'node:crypto';
import {markingRanges,validateExam} from '../src/engine.js';
import {authorized,configured,verifyLogin,makeSession,sessionCookie,sameOrigin,makeLimiter} from './auth.js';
import {blobStore} from './storage.js';
const types=['mock_test','sectional_test','topic_test','previous_paper','quiz'];
const allowedStatus=['draft','published'];
const uuid=()=>randomUUID().replaceAll('-','');
const validId=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const requireThat=(ok,msg)=>{if(!ok)fail(400,msg);};
const label=(x,max=100)=>{requireThat(typeof x==='string'&&x.trim().length>0&&x.trim().length<=max,'Invalid name or label');return x.trim();};
const publicRecord=({path,...e})=>({...e,badges:e.badges||[],displayOrder:e.displayOrder??0});
function cardDetails(body, existing) {
  const badges = body.badges === undefined ? existing?.badges || [] : body.badges;
  requireThat(Array.isArray(badges) && badges.length <= 2, 'Use at most two badges');
  requireThat(badges.every(badge => typeof badge === 'string' && badge.trim() && badge.trim().length <= 28),
    'Badges need 1–28 characters each');
  const cleaned = badges.map(badge => badge.trim());
  requireThat(new Set(cleaned.map(badge => badge.toLowerCase())).size === cleaned.length, 'Use two different badges');
  const displayOrder = body.displayOrder === undefined ? existing?.displayOrder ?? 0 : body.displayOrder;
  requireThat(Number.isInteger(displayOrder) && Math.abs(displayOrder) <= 10000, 'Display order must be a whole number from −10,000 to 10,000');
  return {badges:cleaned,displayOrder};
}
const catalogueView=(data,admin)=>({revision:data.revision,categories:admin?data.categories:data.categories.filter(c=>data.exams.some(e=>e.status==='published'&&(e.categoryId===c.id||data.categories.some(k=>k.id===e.categoryId&&k.parentId===c.id)))),exams:data.exams.filter(e=>admin||e.status==='published').map(publicRecord)});
const readBody=async req=>{let b=req.body;if(b===undefined){let size=0;const chunks=[];for await(const chunk of req){size+=Buffer.byteLength(chunk);if(size>3_500_000)fail(413,'JSON request exceeds 3.5 MB');chunks.push(Buffer.from(chunk));}b=Buffer.concat(chunks).toString('utf8');}if(Buffer.isBuffer(b))b=b.toString('utf8');if(typeof b==='string'){if(Buffer.byteLength(b)>3_500_000)fail(413,'JSON request exceeds 3.5 MB');try{b=JSON.parse(b);}catch{fail(400,'Invalid JSON');}}requireThat(b&&typeof b==='object'&&!Array.isArray(b),'Expected JSON object');if(Buffer.byteLength(JSON.stringify(b))>3_500_000)fail(413,'JSON request exceeds 3.5 MB');return b;};
export function createPortal({store,env=process.env,local=false}={}){const storage=store||blobStore(env),limit=makeLimiter();
return async function handler(req,res,route){res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');const send=(status,obj)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(obj));};
try{const method=req.method;const url=new URL(req.url,'http://local');if(!['GET','POST'].includes(method))fail(405,'Method not allowed');if(method==='POST'&&(!sameOrigin(req,local)||!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')))fail(403,'Same-origin JSON request required');
if(route==='login'){if(method!=='POST')fail(405,'Method not allowed');if(!configured(env))fail(503,'Administrator authentication is not configured');const ip=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').slice(0,200);if(!limit(ip))fail(429,'Too many attempts. Try again later.');const b=await readBody(req);if(!verifyLogin(b.username,b.password,env))fail(401,'Invalid credentials');res.setHeader('Set-Cookie',sessionCookie(makeSession(env),local));return send(200,{authenticated:true});}
if(route==='session'){if(method!=='GET')fail(405,'Method not allowed');return send(200,{authenticated:authorized(req,env)});}
if(route==='logout'){if(method!=='POST')fail(405,'Method not allowed');res.setHeader('Set-Cookie',sessionCookie('',local));return send(200,{ok:true});}
const admin=route==='admin';if(admin&&!authorized(req,env))fail(401,'Administrator login required');if(!admin&&method!=='GET')fail(405,'Method not allowed');if(!['admin','catalogue','exam'].includes(route))fail(404,'Unknown endpoint');
const {data,etag}=await storage.read();if(!data||!Number.isSafeInteger(data.revision)||!Array.isArray(data.exams)||!Array.isArray(data.categories))fail(503,'Catalogue is unavailable');
if(method==='GET'){if(route==='catalogue')return send(200,catalogueView(data,false));if(route==='admin'&&!url.searchParams.has('id'))return send(200,catalogueView(data,true));const id=url.searchParams.get('id'),revision=url.searchParams.get('revision');const e=data.exams.find(e=>e.id===id&&(admin||e.status==='published'));if(!e||(!admin&&revision!==e.revision))fail(404,'Exam not available; refresh the catalogue');const exam=await storage.get(e.path);if(!exam)fail(503,'Exam content unavailable');const metadata=publicRecord(e);metadata.marking??=markingRanges(exam);
if(!admin&&url.searchParams.get('summary')==='1')return send(200,{metadata});
return send(200,{exam,metadata});}
const b=await readBody(req);if(b.catalogueRevision!==data.revision)fail(409,'Catalogue changed. Refresh before saving again.');const next=structuredClone(data);let result={};let pending=null;
switch(b.action){
case 'saveCategory':{const name=label(b.name),parentId=b.parentId||null;const existing=b.id?next.categories.find(c=>c.id===b.id):null;if(b.id&&!existing)fail(404,'Category not found');if(parentId){requireThat(next.categories.some(c=>c.id===parentId&&!c.parentId)&&parentId!==b.id,'Choose a top-level parent category');requireThat(!existing||!next.categories.some(c=>c.parentId===existing.id),'Move child categories first');}requireThat(!next.categories.some(c=>c.id!==b.id&&c.parentId===parentId&&c.name.toLowerCase()===name.toLowerCase()),'Category already exists');const order=Number(b.order??0);requireThat(Number.isInteger(order)&&Math.abs(order)<=10000,'Invalid category order');const c={id:existing?.id||uuid(),name,parentId,order};if(existing)Object.assign(existing,c);else next.categories.push(c);result={id:c.id};break;}
case 'deleteCategory':{requireThat(!next.categories.some(c=>c.parentId===b.id)&&!next.exams.some(e=>e.categoryId===b.id),'Move exams and child categories first');const i=next.categories.findIndex(c=>c.id===b.id);if(i<0)fail(404,'Category not found');next.categories.splice(i,1);break;}
case 'saveExam':{requireThat(next.categories.some(c=>c.id===b.categoryId),'Choose a valid category');requireThat(types.includes(b.type),'Invalid examination type');requireThat(allowedStatus.includes(b.status),'Invalid publication status');let exam;try{exam=validateExam(b.exam);}catch(e){fail(400,e.message);}requireThat(exam.title.length<=300&&(exam.description||'').length<=4000,'Title or description too long');const existing=b.id?next.exams.find(e=>e.id===b.id):null;if(b.id&&!existing)fail(404,'Exam not found');const id=existing?.id||uuid(),revision=uuid();const path=`exams/${id}/${revision}.json`;const e={id,revision,path,...cardDetails(b,existing),marking:markingRanges(exam),title:exam.title,description:exam.description||'',categoryId:b.categoryId,type:b.type,status:b.status,questionCount:exam.questions.length,durationMinutes:exam.durationMinutes,updatedAt:new Date().toISOString()};if(existing)Object.assign(existing,e);else next.exams.push(e);pending={path,exam};result={id,revision};break;}
case 'saveCard':{
  const exam=next.exams.find(e=>e.id===b.id);
  if(!exam)fail(404,'Exam not found');
  Object.assign(exam,cardDetails(b,exam));
  if(!exam.marking){const content=await storage.get(exam.path);if(!content)fail(503,'Exam content unavailable');exam.marking=markingRanges(content);}
  break;
}
case 'status':{const e=next.exams.find(e=>e.id===b.id);if(!e)fail(404,'Exam not found');requireThat(allowedStatus.includes(b.status),'Invalid publication status');e.status=b.status;e.updatedAt=new Date().toISOString();break;}
case 'deleteExam':{const i=next.exams.findIndex(e=>e.id===b.id);if(i<0)fail(404,'Exam not found');next.exams.splice(i,1);break;}
default:fail(400,'Unknown action');}
next.revision++;if(Buffer.byteLength(JSON.stringify(next))>3_000_000)fail(413,'Catalogue size limit reached');if(pending)await storage.put(pending.path,pending.exam);if(!await storage.write(next,etag))fail(409,'Concurrent update. Refresh the catalogue and retry.');return send(200,{...result,catalogue:catalogueView(next,true)});
}catch(e){if(!e.status)console.error('Portal request failed:',e.name);return send(e.status||503,{error:e.status?e.message:'Service unavailable. Check storage configuration and usage.'});}};}
export const portal=createPortal();
