import test from 'node:test';
import assert from 'node:assert/strict';
import {configureMachine,trialMachine,recommendMachine,validateMachine} from '../coach.mjs';
const setup=()=>configureMachine({label:'Chest press · left wall',unit:'lb',min:10,max:200,step:5,notes:'Seat 4'});
test('Calibration starts at actual minimum, increases only one pin, and is bounded to three trials',()=>{
  let m=setup();assert.equal(m.load,10);
  for(let i=0;i<3;i++)m=trialMachine(m,{reps:10,effort:'easy'}).machine;
  assert.equal(m.load,20);assert.equal(m.status,'ready');assert.equal(m.attempts,3);
  assert.throws(()=>trialMachine(m,{reps:10,effort:'easy'}));
});
test('Pain does not calibrate; form-limit trial lowers load and ends trials',()=>{
  let m=setup();assert.equal(trialMachine(m,{reps:10,effort:'target',pain:true}).machine.status,'trial');
  m.load=30;const r=trialMachine(m,{reps:5,effort:'limit'});assert.equal(r.machine.load,25);assert.ok(r.stop);
});
test('Two successful exposures earn a modest increase, while missed reps reduce the next load',()=>{
  let m={...setup(),load:100,status:'ready'};
  const sets=()=>Array.from({length:3},()=>({reps:12,weight:m.load,effort:'target'}));
  m=recommendMachine(m,sets()).machine;assert.equal(m.load,100);assert.equal(m.wins,1);
  m=recommendMachine(m,sets()).machine;assert.equal(m.load,105);assert.equal(m.wins,0);
  m=recommendMachine(m,[{reps:6,weight:105,effort:'limit'}]).machine;assert.equal(m.load,100);
});
test('Missing effort, changed loads, warmups and oversized stack jumps never trigger blind increases',()=>{
  const m={...setup(),load:20,status:'ready',wins:1};
  assert.equal(recommendMachine(m,[{reps:12,weight:20,effort:'easy'}]).machine.load,20);
  assert.equal(recommendMachine(m,[{reps:12,weight:15,effort:'easy'}]).machine.wins,0);
  assert.equal(recommendMachine(m,[{reps:12,weight:20}]).machine.wins,0);
  assert.equal(recommendMachine(m,[{reps:12,weight:20,warmup:true}]).machine.wins,1);
  assert.ok(!validateMachine({...m,step:NaN}));assert.throws(()=>configureMachine({...m,min:100,max:10}));
});

test('Class window respects exact 10:00 or 11:15 onward with 13:05 cutoff',async()=>{
  const {classTimeFits}=await import('../coach.mjs');
  assert.ok(classTimeFits('10:00',50));assert.ok(classTimeFits('12:15',50));assert.ok(classTimeFits('11:15',50));
  assert.ok(!classTimeFits('10:30',50));assert.ok(!classTimeFits('10:45',50));assert.ok(!classTimeFits('12:15',55));assert.ok(!classTimeFits('24:00',10));
});
test('Gym machine profiles and class logs survive backups, while invalid prescriptions are rejected',async()=>{
  const {defaultState,createSession,validateBackup,totalVolume}=await import('../core.mjs');
  const s=defaultState(),m={...setup(),status:'ready',exerciseId:'chestmachine'};
  s.machines={'machine-a':m};s.machineAssignments={chestmachine:'machine-a'};
  s.activeSession=createSession('gymA',1);s.activeSession.machineKeys={chestmachine:'machine-a'};s.activeSession.prescribedLoads={chestmachine:10};
  s.activities=[{id:'class-a',date:'2026-12-01',type:'cs4',minutes:50},{id:'vb-a',date:'2026-12-01',type:'volleyball',minutes:90}];
  const restored=validateBackup(structuredClone(s));assert.equal(restored.machines['machine-a'].notes,'Seat 4');assert.equal(restored.activities.length,2);
  const bad=structuredClone(s);bad.activeSession.prescribedLoads.chestmachine='<unsafe>';assert.throws(()=>validateBackup(bad));
  assert.ok(Math.abs(totalVolume({sets:[{exerciseId:'chestmachine',weight:20,reps:10,unit:'kg'}]})-440.92452436)<.001);
});

test('Pulse guidance separates aerobic estimates from lifting and rejects invalid readings',async()=>{
  const {aerobicRange,pulseGuidance}=await import('../coach.mjs');
  assert.deepEqual(aerobicRange(38),{low:91,high:127});assert.equal(aerobicRange(null),null);
  assert.match(pulseGuidance('strength',150,38),/No target pulse/);
  assert.match(pulseGuidance('run',150,38),/Ease into a walk/);
  assert.match(pulseGuidance('run',110,38),/not a guarantee/);
  assert.throws(()=>pulseGuidance('run',NaN,38));
});
