import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {registerProjectRoutes,projectWindowOpen,projectLink,projectSlots} from '../dist/projects.js';
test('personal project window uses WAT deadline and other slots remain unreleased',()=>{
 assert.equal(projectWindowOpen(new Date('2026-12-01T22:59:59Z')),false);
 assert.equal(projectWindowOpen(new Date('2026-12-01T23:00:00Z')),true);
 assert.equal(projectWindowOpen(new Date('2026-12-09T22:59:59.999Z')),true);
 assert.equal(projectWindowOpen(new Date('2026-12-09T23:00:00Z')),true);
 assert.equal(projectWindowOpen(new Date('2026-12-14T12:00:00Z')),true);
 assert.equal(projectWindowOpen(new Date('2026-12-19T22:59:59.999Z')),true);
 assert.equal(projectWindowOpen(new Date('2026-12-19T23:00:00Z')),false);
 assert.equal(projectSlots.length,3);assert.equal(projectSlots.filter(s=>s.open).length,1);
 assert.equal(projectLink('javascript:alert(1)'),null);assert.equal(projectLink('https://user:pass@example.com'),null);
});
test('project routes enforce owner privacy, DM confirmation, staff decisions and submission state',async()=>{
 const calls=[];let affected=1;
 const pool={execute:async(sql,params)=>{calls.push({sql,params});if(sql.startsWith('SELECT id FROM users'))return [[{id:7}]];if(sql.startsWith('SELECT student_id'))return [[{student_id:8,file_key:'private',file_name:'report.pdf'}]];if(sql.startsWith('SELECT p.'))return [[]];if(sql.startsWith('SELECT cohort'))return [[{cohort:'B'}]];return [{affectedRows:affected,insertId:1}];}};
 const auth=(req,res,next)=>{const role=req.get('x-role');if(!role)return res.sendStatus(401);req.user={id:7,role};next();};
 const staff=(req,res,next)=>['admin','mentor'].includes(req.user.role)?next():res.sendStatus(403);
 const app=express();app.use(express.json());registerProjectRoutes(app,pool,auth,staff,()=>new Date('2026-12-02T10:00:00Z'));const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}/api`;
 const send=(p,role,body,method='PUT')=>fetch(base+p,{method,headers:{...(role?{'x-role':role}:{}),'Content-Type':'application/json'},body:JSON.stringify(body)});
 try{
  assert.equal((await fetch(base+'/projects')).status,401);
  await fetch(base+'/projects',{headers:{'x-role':'student'}});assert.match(calls.find(c=>c.sql.startsWith('SELECT p.')).sql,/WHERE p.student_id=\?/);
  assert.equal((await fetch(base+'/projects/1/file',{headers:{'x-role':'student'}})).status,403);
  assert.equal((await send('/staff/projects/1/topic','student',{approved:true},'PATCH')).status,403);
  assert.equal((await send('/projects/personal/topic','student',{topic:'My DevOps project',summary:'Build a tested deployment pipeline.'})).status,400);
  assert.equal((await send('/projects/personal/topic','student',{topic:'My DevOps project',summary:'Build a tested deployment pipeline.',dmApproved:true})).status,200);
  affected=0;assert.equal((await send('/projects/personal/topic','student',{topic:'Changed project',summary:'Build a tested deployment pipeline.',dmApproved:true})).status,409);
  assert.equal((await send('/projects/personal/submission','student',{repositoryUrl:'https://github.com/example/project',notes:'Implementation and test results included.'})).status,409);
  assert.match(calls.at(-1).sql,/student_id=\?.*status IN \('approved','submitted'\)/);
  affected=1;assert.equal((await send('/staff/projects/1/topic','admin',{approved:true},'PATCH')).status,200);
  assert.equal((await send('/staff/projects/1/result','admin',{score:101,feedback:'Good'},'PATCH')).status,400);
  assert.equal((await send('/staff/projects/1/result','admin',{score:85,feedback:'Clear deployment and test evidence.'},'PATCH')).status,200);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
