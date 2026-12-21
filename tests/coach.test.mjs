import test from 'node:test';
import assert from 'node:assert/strict';
import {configureMachine,trialMachine,recommendMachine,validateMachine,prepareMachine,bridgeMachine,coachPhase,coachSession,coachedVisits,coachVisitAudit,nextSetTarget,coachReview} from '../coach.mjs';
import {defaultState,createSession,validateBackup,dayKey} from '../core.mjs';
const setup=()=>configureMachine({label:'Chest press · left wall',unit:'lb',min:10,max:200,step:5,notes:'Seat 4'});
test('Calibration starts at actual minimum, increases only one pin, and is bounded to three trials',()=>{
  let m=setup();assert.equal(m.load,10);
  for(let i=0;i<3;i++)m=trialMachine(m,{reps:10,effort:'easy'}).machine;
  assert.equal(m.load,20);assert.equal(m.status,'ready');assert.equal(m.attempts,3);
  assert.equal(m.provisional,true);
  assert.throws(()=>trialMachine(m,{reps:10,effort:'easy'}));
});

const enroll=()=>({...defaultState(),coaching:{version:1,enabled:true,enrollment:'coach-test',enrolledAt:new Date('2026-10-01T12:00:00').getTime(),goal:'balanced',background:'returning',limitations:'none',notes:'',proteinHabit:'grams'}});
const ready={energy:'ready',sleep:'normal',recovery:'okay',pain:'no'};
test('Rep progression compares each set with its own prior performance, without copying last-set fatigue',()=>{
  const state=enroll(),m={...setup(),status:'ready',load:40,exerciseId:'chestmachine'};state.machines={press:m};state.machineAssignments={chestmachine:'press'};
  const set=(n,reps,effort='target')=>({exerciseId:'chestmachine',machineKey:'press',unit:'lb',weight:40,setNumber:n,reps,effort});
  state.sessions=[{coach:{enrollment:state.coaching.enrollment},sets:[set(1,10),set(2,9)]}];
  const s={coach:{enrollment:state.coaching.enrollment,reserve:2,gentle:false},sets:[],machineKeys:{chestmachine:'press'},prescribedLoads:{chestmachine:40}};
  assert.equal(nextSetTarget(state,s,'chestmachine').reps,11);s.sets=[set(1,11)];assert.equal(nextSetTarget(state,s,'chestmachine').reps,10);
  s.sets=[set(1,8,'limit')];assert.equal(nextSetTarget(state,s,'chestmachine').reps,8);
});
test('Visit explanations account for partial workouts without silently changing the completion count',()=>{
  const state=enroll();exposure(state,'2026-11-01');const partial=exposure(state,'2026-11-02',{partial:true});partial.sets.pop();
  const audit=coachVisitAudit(state);assert.equal(audit.filter(v=>v.counted).length,1);assert.match(audit[1].reason,/unfinished/);assert.match(audit[1].reason,/chest/i);assert.equal(coachPhase(state).visits,1);
});
function exposure(state,date,{partial=false,ids=['legpress','chestmachine'],load=100}={}){
  const now=new Date(date+'T12:00:00').getTime(),s=createSession('gymA',1,'build',now);s.exerciseIds=ids;s.targets=Object.fromEntries(ids.map(id=>[id,2]));coachSession(state,s,ready);
  s.sets=ids.flatMap(id=>Array.from({length:s.targets[id]},(_,i)=>({exerciseId:id,setNumber:i+1,reps:10,weight:load,machineKey:id+'-machine',unit:'lb',effort:'target',time:now})));
  s.status=partial?'partial':'complete';s.endedAt=now+1800000;state.sessions.push(s);return s;
}
test('Return phase counts complete coached visits, not calendar time, old workouts, partials or same-day duplicates',()=>{
  const state=enroll();state.programStart='2020-01-01';
  exposure(state,'2026-11-01',{partial:true});const old=exposure(state,'2026-11-02');delete old.coach;
  exposure(state,'2026-11-03');exposure(state,'2026-11-03');
  assert.equal(coachPhase(state).visits,1);assert.ok(coachPhase(state).returning);
  for(const date of ['2026-11-04','2026-11-05','2026-11-06','2026-11-07','2026-11-08'])exposure(state,date);
  assert.equal(coachedVisits(state).length,6);assert.ok(!coachPhase(state).returning);
  const trialOnly=exposure(state,'2026-11-09');trialOnly.sets=[];assert.equal(coachedVisits(state).length,6);
});
test('Readiness and restrictions are explicit; targets freeze and gentler visits do not add work',()=>{
  const state=enroll(),s=createSession('gymA',99,'build');
  assert.throws(()=>coachSession(state,s,{}));assert.throws(()=>coachSession(state,s,{...ready,pain:'yes'}));
  state.coaching.limitations='yes';assert.throws(()=>coachSession(state,s,ready));state.coaching.limitations='none';
  coachSession(state,s,{...ready,sleep:'poor'});assert.equal(s.targets.legpress,2);assert.equal(s.coach.reserve,3);assert.equal(s.coach.gentle,true);
  state.activeSession=s;const restored=validateBackup(JSON.parse(JSON.stringify(state)));assert.equal(restored.activeSession.targets.legpress,2);assert.equal(restored.activeSession.coach.readiness.sleep,'poor');
});
test('Provisional calibration resumes beyond the old 20 lb trap, respects daily limits and returns after a hard bridge',()=>{
  const today=new Date('2026-12-01T12:00:00').getTime(),tomorrow=today+86400000;let m=setup();
  for(let i=0;i<3;i++)m=trialMachine(m,{reps:10,effort:'easy'},today).machine;
  assert.equal(m.load,20);assert.ok(m.provisional);assert.equal(prepareMachine(m,today).status,'ready');
  m=prepareMachine(m,tomorrow);assert.equal(m.load,25);assert.equal(m.status,'trial');
  m=trialMachine(m,{reps:10,effort:'target'},tomorrow).machine;assert.equal(m.status,'ready');assert.equal(m.provisional,false);assert.equal(m.load,25);
  m={...m,wins:1};m=recommendMachine(m,[{weight:25,reps:12,effort:'target'}]).machine;assert.equal(m.pendingLoad,30);assert.equal(m.load,25);
  m=bridgeMachine(m,tomorrow);assert.equal(m.load,30);m=trialMachine(m,{reps:5,effort:'limit'},tomorrow).machine;assert.equal(m.load,25);assert.equal(m.pendingLoad,undefined);
  const checked=bridgeMachine({...m,pendingLoad:30,trialDate:'2026-11-01',trialsToday:0},tomorrow);
  const accepted=trialMachine(checked,{reps:10,effort:'easy'},tomorrow).machine;
  assert.equal(accepted.load,30);assert.equal(accepted.status,'ready');assert.equal(accepted.pendingLoad,undefined);assert.equal(accepted.provisional,false);
  const zero={...setup(),load:0,min:0,status:'ready',wins:1};assert.equal(recommendMachine(zero,[{weight:0,reps:12,effort:'target'}]).machine.pendingLoad,5);
});
test('Next rep prompts stay bounded, separate machines and pause for pain instead of pushing',()=>{
  const state=enroll(),m={...setup(),load:40,status:'ready',exerciseId:'legpress'};state.machines={'press-a':m};state.machineAssignments={legpress:'press-a'};
  const s=coachSession(state,createSession('gymA',1),ready);s.machineKeys={legpress:'press-a'};s.prescribedLoads={legpress:40};
  s.sets=[{exerciseId:'legpress',machineKey:'press-a',unit:'lb',weight:40,reps:10,effort:'easy'}];assert.equal(nextSetTarget(state,s,'legpress').reps,11);
  s.sets[0].reps=12;assert.equal(nextSetTarget(state,s,'legpress').reps,12);
  state.coachPain.push({exerciseId:'legpress',resolved:false});assert.equal(nextSetTarget(state,s,'legpress').pause,true);
  state.coachPain=[];s.sets=[];state.sessions=[{sets:[{exerciseId:'legpress',machineKey:'different',unit:'lb',weight:40,reps:12}],coach:s.coach}];assert.equal(nextSetTarget(state,s,'legpress').reps,8);
});
test('Volume increases are capped across 14 days and never paired with a new load',()=>{
  const state=enroll();for(const id of ['legpress','chestmachine']){state.machines[id+'-machine']={...setup(),status:'ready',load:100,exerciseId:id};state.machineAssignments[id]=id+'-machine';}
  for(let i=1;i<=6;i++)exposure(state,`2026-11-${String(i).padStart(2,'0')}`);
  const seventh=exposure(state,'2026-11-08');assert.equal(seventh.coach.raised.length,2);assert.equal(seventh.targets.legpress,3);
  const eighth=exposure(state,'2026-11-09');assert.equal(eighth.coach.raised.length,0);assert.equal(eighth.targets.legpress,3);
  const other=enroll();other.machines=structuredClone(state.machines);other.machineAssignments=structuredClone(state.machineAssignments);
  for(let i=1;i<=6;i++)exposure(other,`2026-11-${String(i).padStart(2,'0')}`);
  other.machines['legpress-machine'].load=105;const s=coachSession(other,createSession('gymA',1,'build',new Date('2026-11-08T12:00:00').getTime()),ready);assert.equal(s.targets.legpress,2);assert.ok(!s.coach.raised.includes('legpress'));
  other.machines['legpress-machine'].load=100;other.sessions[4].sets.filter(v=>v.exerciseId==='legpress').forEach(v=>v.machineKey='different-machine');
  const changed=coachSession(other,createSession('gymA',1,'build',new Date('2026-11-08T12:00:00').getTime()),ready);assert.equal(changed.targets.legpress,2);
  const tired=enroll();tired.machines=structuredClone(state.machines);tired.machineAssignments=structuredClone(state.machineAssignments);for(let i=1;i<=6;i++)exposure(tired,`2026-11-${String(i).padStart(2,'0')}`);
  tired.sessions[4].coach.gentle=true;tired.sessions[5].coach.gentle=true;assert.equal(exposure(tired,'2026-11-08').coach.raised.length,0);
});
test('Coaching, holds, class effort and protein habits survive old/new backup validation',()=>{
  const state=enroll(),now=Date.now();state.coaching.proteinHabit='meals';state.coachPain=[{id:'hold-a',date:dayKey(),time:now,exerciseId:'legpress',resolved:false}];state.proteinChecks=[{date:dayKey(),slot:'breakfast'}];state.activities=[{id:'class-a',date:dayKey(),type:'cs4',minutes:45,effort:7}];
  const restored=validateBackup(JSON.parse(JSON.stringify(state)));assert.equal(restored.coaching.proteinHabit,'meals');assert.equal(restored.coachPain[0].resolved,false);assert.equal(restored.activities[0].effort,7);
  const bad=structuredClone(state);bad.coachPain[0].resolved='no';assert.throws(()=>validateBackup(bad));
  const old=defaultState();delete old.coaching;delete old.coachPain;assert.equal(validateBackup(old).coaching,null);
  assert.match(coachReview(state).message,/hold/);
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

test('Shoulder raises calibrate to their own rep range; a new rear-delt block starts at one set',()=>{
  const m=setup();assert.equal(trialMachine(m,{reps:8,effort:'target'},Date.now(),{min:12,max:20}).machine.status,'blocked');
  assert.equal(trialMachine(m,{reps:12,effort:'target'},Date.now(),{min:12,max:20}).machine.status,'ready');
  const state=enroll(),s=coachSession(state,createSession('gymC',1),ready);assert.equal(s.targets.rearDeltMachine,1);assert.ok(!s.exerciseIds.includes('lateralMachine'));
  assert.equal(createSession('gymA',1).exerciseIds[0],'lateralMachine');assert.equal(createSession('gymB',1).exerciseIds[0],'shoulderMachine');
});
test('Thursday lateral work earns a separate one-set slot, shares the budget, and respects recovery',()=>{
  const state=enroll();for(let i=1;i<=6;i++)exposure(state,`2026-11-${String(i).padStart(2,'0')}`);
  for(const id of ['rearDeltMachine','lateralMachine']){state.machines[id+'-machine']={...setup(),load:20,status:'ready',exerciseId:id};state.machineAssignments[id]=id+'-machine';}
  for(const [date,workout,id] of [['2026-11-07','gymA','lateralMachine'],['2026-11-08','gymC','rearDeltMachine'],['2026-11-09','gymA','lateralMachine'],['2026-11-10','gymC','rearDeltMachine']]){
    const v=exposure(state,date,{ids:[id,'legpress'],load:20});v.workoutId=workout;v.coach.raised=[];v.targets[id]=id==='rearDeltMachine'?1:2;v.sets=v.sets.filter(set=>set.exerciseId!==id||set.setNumber<=v.targets[id]);
  }
  const now=new Date('2026-11-12T12:00:00').getTime(),s=coachSession(state,createSession('gymC',1,'build',now),ready);
  assert.equal(s.targets.lateralMachine,1);assert.equal(s.targets.rearDeltMachine,2);assert.equal(s.coach.raised.length,2);state.activeSession=s;assert.equal(validateBackup(JSON.parse(JSON.stringify(state))).activeSession.repRanges.lateralMachine.min,12);
  const easy=coachSession(state,createSession('gymC',1,'build',now),{...ready,recovery:'tired'});assert.ok(!easy.exerciseIds.includes('lateralMachine'));assert.equal(easy.targets.rearDeltMachine,1);
  state.coachPain=[{exerciseId:'lateralMachine',resolved:false}];assert.ok(!coachSession(state,createSession('gymC',1,'build',now),ready).exerciseIds.includes('lateralMachine'));
});
test('Legacy gym workouts without saved plans retain the former lineup and rep ranges',()=>{
  const s=defaultState();s.activeSession=createSession('gymC',1);delete s.activeSession.exerciseIds;delete s.activeSession.targets;delete s.activeSession.repRanges;
  const restored=validateBackup(s);assert.ok(!restored.activeSession.exerciseIds.includes('rearDeltMachine'));
  const a=defaultState();a.activeSession=createSession('gymA',1);delete a.activeSession.repRanges;assert.equal(validateBackup(a).activeSession.repRanges.lateralMachine.min,8);
  assert.equal(createSession('gymA',1).repRanges.lateralMachine.min,12);
});
