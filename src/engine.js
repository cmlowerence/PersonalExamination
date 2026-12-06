export const VERSION='1.0';
export const STORAGE='personal-exam-v1';
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const str=x=>typeof x==='string'&&x.trim().length>0;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const id=x=>str(x)&&/^[a-zA-Z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const fail=(p,m)=>{throw new Error(`${p}: ${m}`)};
const check=(ok,p,m)=>{if(!ok)fail(p,m)};
const clone=x=>JSON.parse(JSON.stringify(x));
const types=['single_select','multi_select','true_false','numeric','integer','assertion_reason'];
export function parseJSON(text){
  if(text.length>10_000_000) throw Error('File is too large (10 MB limit).');
  return JSON.parse(text.replace(/^\uFEFF/,'').trim().replace(/^```(?:json)?\s*\n/i,'').replace(/\n```\s*$/,''));
}
function marking(m,p){check(isObj(m),p,'expected marking object');for(const k of ['correct','incorrect','unattempted'])check(finite(m[k])&&Math.abs(m[k])<=100000,p+'.'+k,'expected finite number, magnitude ≤ 100000');check(m.correct>0&&m.incorrect<=0&&m.unattempted<=0,p,'correct must be positive; deductions must be zero or negative');return {correct:m.correct,incorrect:m.incorrect,unattempted:m.unattempted};}
function optionalText(x,p){if(x!==undefined)check(typeof x==='string',p,'expected text');}
// Use canonical language tags so a saved preference matches the same translation on reload.
export function languageTag(value) {
  if (typeof value !== 'string' || !/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/.test(value)) return null;
  try { return Intl.getCanonicalLocales(value)[0]; }
  catch { return null; }
}

function validateLanguage(q, examLanguage, path) {
  if (q.language !== undefined) check(languageTag(q.language), path+'.language', 'use a language code such as en, hi or en-GB');
  if (q.languageLocked !== undefined) check(typeof q.languageLocked === 'boolean', path+'.languageLocked', 'expected boolean');
  if (q.translations === undefined) return;
  const field = path+'.translations';
  check(isObj(q.translations), field, 'expected translations keyed by language code');
  check(Object.keys(q.translations).length <= 12, field, 'use up to 12 translations');
  const languages = new Set([languageTag(q.language) || examLanguage]);
  const optionIds = q.options?.map(option => option.id) || [];
  for (const [language, translation] of Object.entries(q.translations)) {
    const key = languageTag(language);
    const entry = field+'.'+language;
    check(key && !languages.has(key), entry, 'use a distinct language code');
    languages.add(key);
    check(!q.languageLocked, entry, 'remove translations from language-locked questions');
    check(isObj(translation) && str(translation.question), entry+'.question', 'required');
    if (str(q.passage)) check(str(translation.passage), entry+'.passage', 'translate the question passage');
    for (const field of ['passage','explanation','additionalInfo']) optionalText(translation[field], entry+'.'+field);
    if (optionIds.length) {
      const options = translation.options;
      check(isObj(options) && Object.keys(options).length === optionIds.length &&
        optionIds.every(id => Object.hasOwn(options, id) && str(options[id])),
      entry+'.options', 'translate every option using its original ID');
    } else {
      check(translation.options === undefined, entry+'.options', 'numeric questions have no options');
    }
    if (translation.optionExplanations !== undefined) {
      check(isObj(translation.optionExplanations), entry+'.optionExplanations', 'expected object');
      for (const [option, explanation] of Object.entries(translation.optionExplanations)) {
        check(optionIds.includes(option) && str(explanation), entry+'.optionExplanations', 'unknown option or empty explanation');
      }
    }
  }
}

export function examLanguages(exam) {
  const base = languageTag(exam.language) || 'en';
  const languages = new Set([base]);
  for (const q of exam.questions) {
    const translated = Object.keys(q.translations || {});
    if (!translated.length) continue;
    languages.add(languageTag(q.language) || base);
    for (const code of translated) languages.add(languageTag(code));
  }
  return [...languages];
}

export function questionText(exam, question, requested) {
  const original = languageTag(question.language) || languageTag(exam.language);
  const key = question.languageLocked ? undefined :
    Object.keys(question.translations || {}).find(key => languageTag(key) === requested);
  const translation = key ? question.translations[key] : undefined;
  return {language: translation ? requested : original, original, translation};
}

export function markingRanges(exam) {
  const effective = exam.questions.map(q => q.marking || exam.marking);
  return Object.fromEntries(['correct','incorrect','unattempted'].map(kind => {
    const values = effective.map(m => m[kind]);
    return [kind, [Math.min(...values), Math.max(...values)]];
  }));
}

export function validateExam(e){
  check(isObj(e),'exam','expected object');check(e.schemaVersion===VERSION,'schemaVersion','expected "1.0"');check(id(e.id),'id','use unique letters, digits, underscores or hyphens');check(str(e.title),'title','required');optionalText(e.description,'description');check(e.durationMinutes===null||(finite(e.durationMinutes)&&e.durationMinutes>0&&e.durationMinutes<=1440),'durationMinutes','use null for untimed or 0 < minutes ≤ 1440');marking(e.marking,'marking');
  const examLanguage = languageTag(e.language) || 'en';
  if (e.language !== undefined) check(languageTag(e.language), 'language', 'use a language code such as en or hi');
  for(const k of ['shuffleQuestions','shuffleOptions'])if(e[k]!==undefined)check(typeof e[k]==='boolean',k,'expected boolean');
  check(Array.isArray(e.questions)&&e.questions.length>=1&&e.questions.length<=1000,'questions','expected 1–1000 questions');const seen=new Set();
  e.questions.forEach((q,i)=>{const p=`questions[${i}]`;check(isObj(q),p,'expected object');check(id(q.id)&&!seen.has(q.id),p+'.id','must be valid and unique');seen.add(q.id);check(str(q.question),p+'.question','required');check(str(q.section),p+'.section','required');check(str(q.explanation),p+'.explanation','required');check(types.includes(q.type),p+'.type','unsupported question type');for(const k of ['topic','difficulty','additionalInfo','passage'])optionalText(q[k],p+'.'+k);if(q.difficulty!==undefined)check(['easy','moderate','hard'].includes(q.difficulty),p+'.difficulty','expected easy, moderate or hard');if(q.marking!==undefined)marking(q.marking,p+'.marking');if(q.references!==undefined)check(Array.isArray(q.references)&&q.references.every(str),p+'.references','expected text array');
    if(['numeric','integer'].includes(q.type)){check(finite(q.correctValue),p+'.correctValue','required finite number');if(q.type==='integer')check(Number.isSafeInteger(q.correctValue),p+'.correctValue','expected safe integer');if(q.tolerance!==undefined)check(finite(q.tolerance)&&q.tolerance>=0&&(q.type!=='integer'||q.tolerance===0),p+'.tolerance','invalid tolerance');check(q.options===undefined&&q.correctAnswers===undefined,p,'numeric questions must not contain options/correctAnswers');}
    else {check(Array.isArray(q.options)&&q.options.length>=2&&q.options.length<=10,p+'.options','expected 2–10 options');const ids=new Set();q.options.forEach((o,j)=>{check(isObj(o)&&id(o.id)&&!ids.has(o.id)&&str(o.text),`${p}.options[${j}]`,'unique id and text required');ids.add(o.id)});check(Array.isArray(q.correctAnswers)&&q.correctAnswers.length>0&&new Set(q.correctAnswers).size===q.correctAnswers.length&&q.correctAnswers.every(a=>ids.has(a)),p+'.correctAnswers','must reference distinct existing options');check(q.type==='multi_select'||q.correctAnswers.length===1,p+'.correctAnswers','exactly one answer required');if(q.type==='true_false')check(q.options.length===2&&ids.has('true')&&ids.has('false'),p+'.options','true_false requires IDs true and false');if(q.optionExplanations!==undefined){check(isObj(q.optionExplanations),p+'.optionExplanations','expected object');for(const [k,v] of Object.entries(q.optionExplanations))check(ids.has(k)&&str(v),p+'.optionExplanations','unknown option or empty explanation');}}
    validateLanguage(q, examLanguage, p);
  });return clone(e);
}
export const freshDB=()=>({version:1,exams:[],attempts:[],theme:'light'});
export const uid=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
function shuffled(a,rng){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
export function createAttempt(e,{subset=null,now=Date.now(),rng=Math.random}={}){let qs=e.questions.filter(q=>!subset||subset.includes(q.id));check(qs.length>0,'attempt','no questions selected');const order=e.shuffleQuestions?shuffled(qs.map(q=>q.id),rng):qs.map(q=>q.id);const optionOrder=Object.fromEntries(qs.filter(q=>q.options).map(q=>[q.id,e.shuffleOptions&&q.type!=='true_false'?shuffled(q.options.map(o=>o.id),rng):q.options.map(o=>o.id)]));return {id:uid(),examId:e.id,startedAt:now,deadline:e.durationMinutes===null?null:now+e.durationMinutes*60000,finishedAt:null,order,optionOrder,answers:{},review:[],visited:[order[0]],index:0,reason:null,questionTimes:{}};}
export const answered=(v)=>Array.isArray(v)?v.length>0:typeof v==='string'&&v.trim()!=='';
export function validResponse(q,v){if(['numeric','integer'].includes(q.type))return typeof v==='string'&&v.length<=100&&v.trim()!==''&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v.trim())&&Number.isFinite(Number(v))&&(q.type!=='integer'||Number.isSafeInteger(Number(v)));return Array.isArray(v)&&v.length>0&&(q.type==='multi_select'||v.length===1)&&new Set(v).size===v.length&&v.every(x=>q.options.some(o=>o.id===x));}
export function grade(q,v,base){const m=q.marking||base;let status='skipped';if(answered(v)){let correct=false;if(validResponse(q,v)){if(['numeric','integer'].includes(q.type)){const n=Number(v);correct=Math.abs(n-q.correctValue)<=(q.tolerance||0);}else correct=v.length===q.correctAnswers.length&&q.correctAnswers.every(x=>v.includes(x));}status=correct?'correct':'incorrect';}return {status,marks:status==='skipped'?m.unattempted:m[status],max:m.correct};}
export function score(e,a){const byId=new Map(e.questions.map(q=>[q.id,q]));const rows=a.order.map(qid=>{const q=byId.get(qid);return {q,...grade(q,a.answers[qid],e.marking),answer:a.answers[qid],timeMs:a.questionTimes?.[qid]??null};});const sum=rs=>{const r={correct:0,incorrect:0,skipped:0,score:0,max:0,negative:0,total:rs.length};for(const x of rs){r[x.status]++;r.score+=x.marks;r.max+=x.max;if(x.marks<0)r.negative+=x.marks;}r.accuracy=r.correct+r.incorrect?100*r.correct/(r.correct+r.incorrect):null;return r;};const groups=new Map();for(const r of rows){if(!groups.has(r.q.section))groups.set(r.q.section,[]);groups.get(r.q.section).push(r);}return {...sum(rows),rows,sections:[...groups].map(([name,rs])=>({name,...sum(rs)}))};}
export function recordQuestionTime(attempt, qid, from, to) {
  if (attempt.finishedAt !== null || attempt.order[attempt.index] !== qid) return;
  const start = Math.max(attempt.startedAt, attempt.questionTimeCheckedAt ?? attempt.startedAt, from);
  const end = Math.min(attempt.deadline ?? Infinity, to);
  if (end <= start) return;
  attempt.questionTimes ??= {};
  attempt.questionTimes[qid] = (attempt.questionTimes[qid] || 0) + end - start;
  attempt.questionTimeCheckedAt = end;
}

function validateQuestionTimes(attempt) {
  const limit = attempt.finishedAt ?? attempt.deadline ?? Infinity;
  const checkpoint = attempt.questionTimeCheckedAt;
  if (checkpoint !== undefined) {
    check(finite(checkpoint) && checkpoint >= attempt.startedAt && checkpoint <= limit,
      'attempt.questionTimeCheckedAt', 'invalid timestamp');
  }
  if (attempt.questionTimes === undefined) return;
  check(isObj(attempt.questionTimes), 'attempt.questionTimes', 'invalid times');
  let total = 0;
  for (const [qid, ms] of Object.entries(attempt.questionTimes)) {
    check(attempt.order.includes(qid) && finite(ms) && ms >= 0, 'attempt.questionTimes', 'invalid question or duration');
    total += ms;
  }
  check(finite(total) && total <= (checkpoint ?? limit) - attempt.startedAt + 0.01, 'attempt.questionTimes', 'time exceeds attempt duration');
}

export function finish(a,reason='manual',now=Date.now()){if(a.finishedAt!==null)return false;const expired=a.deadline!==null&&now>=a.deadline;a.finishedAt=expired?a.deadline:Math.max(a.questionTimeCheckedAt??a.startedAt,now);a.reason=expired?'timeout':reason;return true;}
export function expire(db,now=Date.now()){let changed=false;for(const a of db.attempts)if(a.finishedAt===null&&a.deadline!==null&&a.deadline<=now)changed=finish(a,'timeout',now)||changed;return changed;}
export function validateDB(db){check(isObj(db)&&db.version===1&&Array.isArray(db.exams)&&Array.isArray(db.attempts),'backup','invalid backup structure');const exams=db.exams.map(validateExam), map=new Map(exams.map(e=>[e.id,e]));check(map.size===exams.length,'backup','duplicate exam IDs');const ids=new Set();for(const a of db.attempts){check(isObj(a)&&id(a.id)&&!ids.has(a.id)&&map.has(a.examId),'attempt','invalid id or exam');ids.add(a.id);const e=map.get(a.examId), qs=new Map(e.questions.map(q=>[q.id,q]));check(finite(a.startedAt)&&(a.deadline===null||finite(a.deadline)&&a.deadline>a.startedAt)&&(a.finishedAt===null||finite(a.finishedAt)&&a.finishedAt>=a.startedAt&&(a.deadline===null||a.finishedAt<=a.deadline)),'attempt','invalid timestamps');check(Array.isArray(a.order)&&a.order.length&&new Set(a.order).size===a.order.length&&a.order.every(x=>qs.has(x)),'attempt','invalid question order');check(Number.isInteger(a.index)&&a.index>=0&&a.index<a.order.length,'attempt','invalid index');for(const k of ['visited','review'])check(Array.isArray(a[k])&&new Set(a[k]).size===a[k].length&&a[k].every(x=>a.order.includes(x)),'attempt',`invalid ${k}`);validateQuestionTimes(a);if(a.language!==undefined)check(examLanguages(e).includes(a.language),'attempt.language','unknown examination language');check(isObj(a.answers)&&isObj(a.optionOrder),'attempt','invalid answers or option order');for(const [k,v] of Object.entries(a.answers)){const q=qs.get(k);check(a.order.includes(k)&&q&&(validResponse(q,v)||(['numeric','integer'].includes(q.type)&&typeof v==='string'&&v.length<=100)),'attempt','invalid saved answer');}for(const k of a.order){const q=qs.get(k);if(q.options){const o=a.optionOrder[k];check(Array.isArray(o)&&o.length===q.options.length&&new Set(o).size===o.length&&o.every(x=>q.options.some(y=>y.id===x)),'attempt','invalid option order');}}}return {version:1,exams,attempts:clone(db.attempts),theme:db.theme==='dark'?'dark':'light'};}
export function formatMarks(n){return Number(n.toFixed(6)).toString();}
export function makePrompt({title,count,duration,correct,incorrect,extra,language,translations=[],pdf=false}) {
  const sample = {
    schemaVersion:VERSION, id:'unique-exam-id', title, description:'Short test description',
    ...(language ? {language} : {}), durationMinutes:duration, marking:{correct,incorrect,unattempted:0},
    shuffleQuestions:false, shuffleOptions:false, questions:[{
      id:'q001', section:'Subject', topic:'Topic', difficulty:'moderate', type:'single_select',
      question:'Question text', options:[{id:'a',text:'Option A'},{id:'b',text:'Option B'}],
      correctAnswers:['a'], explanation:'Explain why the answer is correct.',
      optionExplanations:{a:'Independent explanation of option A',b:'Independent explanation of option B and why it does not fit'},
      ...(translations.length ? {translations:Object.fromEntries(translations.map(code => [code, {
        question:'Translated question', options:{a:'Translated option A',b:'Translated option B'}, explanation:'Translated reasoning',
        optionExplanations:{a:'Translated explanation of A',b:'Translated explanation of B'}
      }]))} : {})
    }]
  };
  const languageInstructions = translations.length
    ? `Use ${language || 'en'} for the original question content and add translations in ${translations.join(', ')}. Translate the full question, passage when present, every option, the explanation and independent option explanations. Keep the original option IDs in translation options. For language-subject questions set language to the original language code and languageLocked to true, and omit translations so the language being examined is preserved.`
    : language ? `Use ${language} for the original question content. When a question assesses another language, set its language and languageLocked fields and preserve its original wording.` : '';
  const pdfInstructions = pdf
    ? 'Provide the JSON as a separate file. Also supply two separate PDF files if file creation is available: a question paper with no solutions and an answer key with correct answers and explanations. Otherwise provide separately labeled, print-ready question paper and answer key documents. Keep all document output separate from the JSON.'
    : 'Return ONLY valid JSON (no Markdown).';
  return [
    `Create an exam titled ${title}. Generate exactly ${count} questions. Duration: ${duration} minutes (null means untimed). Marking: +${correct} correct, ${incorrect} incorrect, 0 skipped.`,
    extra ? `Test brief: ${extra}` : '',
    'Set description to a concise overview of the test, subjects and weightage. Use the brief to guide topic coverage and difficulty.',
    'Explain why the correct answer fits. For every option, include a self-contained explanation of what it means and whether it applies. For close distractors, name the distinction that makes them tempting and explain how to distinguish them under exam conditions.',
    'Keep IDs unique and use original option IDs in correctAnswers. Use Unicode or LaTeX inside $...$ (escape backslashes in JSON). References are optional and must be genuine. For numeric/integer questions omit options and correctAnswers, use correctValue (number) and optional tolerance (zero for integer). Supported types: single_select, multi_select, true_false (IDs true and false), numeric, integer, assertion_reason. Use passage for reading questions. Per-question marking overrides are optional.',
    languageInstructions, pdfInstructions,
    'Follow this JSON structure with original, verified questions:', JSON.stringify(sample,null,2)
  ].filter(Boolean).join('\n\n');
}
