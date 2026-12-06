import test from 'node:test';
import assert from 'node:assert/strict';
import {isPublicSnapshot,recentExams} from '../src/domain/catalogue.js';
const id='a'.repeat(32), rev='b'.repeat(32), next='c'.repeat(32);
const personal={id:'my-exam'}, saved={id:`public-${id}-${rev}`}, edited={id:`public-${id}-${next}`};
const published={id,revision:rev,status:'published'};
test('recent exams retain personal imports and published snapshots',()=>{
 assert.equal(isPublicSnapshot(saved),true);
 assert.equal(isPublicSnapshot({id:'public-my-exam'}),false);
 assert.deepEqual(recentExams([personal,saved],{exams:[published]}),[saved,personal]);
});
test('unpublished/deleted and superseded snapshots are not recent',()=>{
 const list=[personal,saved,edited];
 assert.deepEqual(recentExams(list,{exams:[]}),[personal]);
 assert.deepEqual(recentExams(list,{exams:[{...published,status:'draft'}]}),[personal]);
 assert.deepEqual(recentExams(list,{exams:[{...published,revision:next}]}),[edited,personal]);
 assert.equal(list.length,3);
});
test('offline or unchecked catalogue does not advertise public snapshots',()=>{
 assert.deepEqual(recentExams([personal,saved]),[personal]);
});
test('filter before limiting to six recent exams',()=>{
 const list=Array.from({length:8},(_,i)=>({id:'personal-'+i}));
 assert.deepEqual(recentExams([...list,saved],{exams:[]}),list.slice(-6).reverse());
});
