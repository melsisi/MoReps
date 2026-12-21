import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import * as core from '../core.mjs';
import * as data from '../data.mjs';
import * as moves from '../moves.mjs';
import * as coach from '../coach.mjs';
import * as repo from '../repo-backup.mjs';

// Exercise the application's event wiring with an in-memory document and storage.
// Layout and native browser behavior still require a visual browser check.
async function harness(saved=core.defaultState(),extra={}) {
  const elements=new Map(),listeners=new Map(),stored=new Map([[core.STORAGE_KEY,JSON.stringify(saved)]]);
  let now=Date.now(),tick;
  const element=id=>{
    if(!elements.has(id))elements.set(id,{innerHTML:'',value:'',min:'0',max:'600',classList:{add(){},remove(){}},addEventListener(){},querySelector(){return null;},querySelectorAll(){return [];},replaceChildren(){this.innerHTML='';}});
    return elements.get(id);
  };
  const dispatch=(name,event)=>Promise.all((listeners.get(name)||[]).map(fn=>fn(event)));
  const context=vm.createContext({...core,...data,...moves,...coach,...repo,startMotion(){},
    createSession:(id,week,intensity)=>core.createSession(id,week,intensity,now),
    toggleWorkTimer:t=>core.toggleWorkTimer(t,now),settleWorkTimer:t=>core.settleWorkTimer(t,now),timerRemaining:t=>core.timerRemaining(t,now),
    Date:class extends Date {static now(){return now;}},
    document:{querySelector:element,getElementById:element,querySelectorAll:()=>[],body:element('body'),addEventListener:(name,fn)=>listeners.set(name,[...(listeners.get(name)||[]),fn])},
    window:{addEventListener(){},scrollTo(){}},navigator:{},location:{hash:'#train'},
    localStorage:{getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)},
    requestAnimationFrame(){},setInterval(fn){tick=fn;},setTimeout(){},clearTimeout(){},
    ...extra,matchMedia:()=>({matches:true}),FormData:class {constructor(form){this.values=form.values;}get(key){return this.values[key]??null;}}
  });
  const source=(await readFile(new URL('../app.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'');
  vm.runInContext(source+'\nglobalThis.inspectState=()=>state;',context);
  const click=(action,extra={})=>dispatch('click',{target:{closest:()=>({dataset:{action,...extra}})}});
  return {click,element,state:context.inspectState,connection:()=>JSON.parse(stored.get(repo.CONNECTION_KEY)||'null'),persisted:()=>JSON.parse(stored.get(core.STORAGE_KEY)),
    advance(ms){now+=ms;tick();},
    change(id,value){element(id).value=value;dispatch('change',{target:{id,value}});},
    submit(id,values){return dispatch('submit',{preventDefault(){},target:{id,values}});},
    log(reps,weight=0,effort=null){return dispatch('submit',{preventDefault(){},target:{id:'set-form',values:{reps:String(reps),weight:String(weight),effort}}});}
  };
}

test('Timed workout flow keeps load through pause/reload, awards no automatic sets, and logs once',async()=>{
  let app=await harness();
  assert.match(app.element('#app').innerHTML,/39 moves/);
  app.click('start',{workout:'homeA'});
  for(let i=0;i<5;i++)app.click('skip-exercise');
  app.element('reps').value='30';app.element('load').value='12';app.click('work-toggle');
  app.advance(5000);app.click('work-toggle');
  assert.equal(app.state().activeSession.workTimer.remainingMs,25000);
  app.change('load','-5');assert.equal(app.persisted().activeSession.workTimer.weight,12);
  app.element('load').value='12';app.click('step',{input:'load',delta:'2'});
  assert.equal(app.persisted().activeSession.workTimer.weight,14);
  app=await harness(app.persisted());app.click('resume');
  assert.match(app.element('#overlay-root').innerHTML,/value="14"/);
  app.element('load').value='14';app.click('work-toggle');
  app.log(30,14);assert.equal(app.state().activeSession.sets.length,0);
  app.advance(25001);assert.equal(app.state().activeSession.workTimer.done,true);
  assert.equal(app.state().activeSession.sets.length,0);assert.equal(core.totalXP(app.state()),0);
  app.log(30,14);assert.equal(app.state().activeSession.sets.length,1);
  app.log(30,14);assert.equal(app.state().activeSession.sets.length,1);
  assert.equal(app.state().activeSession.workTimer,null);
  assert.ok(app.state().activeSession.restUntil>Date.now());
});

test('Unilateral timer blocks logging until side two; swaps persist in the saved plan',async()=>{
  const app=await harness();app.click('start',{workout:'homeA'});
  app.click('swap',{id:'stepup'});assert.equal(app.persisted().activeSession.exerciseIds[0],'stepup');
  app.click('intensity',{mode:'foundation'});assert.equal(app.state().activeSession.targets.stepup,3);
  for(let i=0;i<5;i++)app.click('skip-exercise');
  app.click('swap',{id:'suitcase'});app.element('reps').value='1';app.element('load').value='10';app.click('work-toggle');
  app.advance(1001);assert.equal(app.state().activeSession.workTimer.awaitingSide,true);
  assert.match(app.element('#overlay-root').innerHTML,/Start side 2/);
  app.log(1,10);assert.equal(app.state().activeSession.sets.length,0);
  app.click('work-toggle');assert.equal(app.state().activeSession.workTimer.side,2);
  app.advance(1001);app.log(1,10);assert.equal(app.state().activeSession.sets.length,1);
});

test('Machine onboarding gates logging, persists the exact machine, and requires effort',async()=>{
  const initial=core.defaultState();initial.coaching={version:1,enabled:false,enrollment:'legacy-test',enrolledAt:Date.now(),goal:'balanced',background:'returning',limitations:'none',notes:'',proteinHabit:'grams'};let app=await harness(initial);app.click('start',{workout:'gymA'});app.click('skip-exercise');
  assert.match(app.element('#overlay-root').innerHTML,/FIRST TIME HERE/);
  app.submit('machine-setup',{label:'Leg press A',unit:'kg',min:'20',max:'200',step:'5',notes:'Seat 4'});
  assert.equal(app.state().activeSession.sets.length,0);
  app.submit('machine-trial',{reps:'10',effort:'target'});app.click('skip-rest');
  const key=app.state().machineAssignments.legpress;
  assert.equal(app.state().machines[key].load,20);assert.equal(app.state().activeSession.sets.length,0);
  app=await harness(app.persisted());app.click('resume');
  assert.match(app.element('#overlay-root').innerHTML,/Seat 4/);
  app.log(10,20);assert.equal(app.state().activeSession.sets.length,0);
  app.log(10,20,'target');assert.equal(app.state().activeSession.sets[0].unit,'kg');
  assert.equal(app.state().activeSession.sets[0].machineKey,key);
});
test('Undo does not duplicate progression and saving a partial session updates only completed machines',async()=>{
  const initial=core.defaultState(),m={...coach.configureMachine({label:'Leg press',unit:'lb',min:10,max:200,step:5}),status:'ready',load:100,wins:1,exerciseId:'legpress'};
  initial.machines={'machine-a':m};initial.machineAssignments={legpress:'machine-a'};initial.coaching={version:1,enabled:false,enrollment:'legacy-test',enrolledAt:Date.now(),goal:'balanced',background:'returning',limitations:'none',notes:'',proteinHabit:'grams'};
  const app=await harness(initial);app.click('start',{workout:'gymA'});app.click('skip-exercise');
  for(let i=0;i<3;i++){app.log(12,100,'target');if(i<2)app.click('skip-rest');}
  assert.equal(app.state().machines['machine-a'].load,100);
  app.click('undo-set');app.log(12,100,'target');app.click('finish-early');
  assert.equal(app.state().machines['machine-a'].load,105);assert.equal(app.state().sessions.length,1);
  assert.equal(app.state().sessions[0].status,'partial');assert.equal(app.state().sessions[0].loadDecisions[0].load,105);assert.match(app.element('#overlay-root').innerHTML,/Your next loads/);assert.equal(core.validateBackup(app.persisted()).sessions[0].loadDecisions[0].load,105);
});
test('A completed lifting session counts even when its optional run is skipped',async()=>{
  const s=core.defaultState();s.activeSession=core.createSession('gymA',1);
  s.activeSession.exerciseIds=['pushup','easyrun'];s.activeSession.targets={pushup:1,easyrun:1};
  s.activeSession.exerciseIndex=1;s.activeSession.sets=[{exerciseId:'pushup',setNumber:1,reps:10,weight:0,time:Date.now()}];
  const app=await harness(s);app.click('resume');app.click('skip-exercise');
  assert.equal(app.state().sessions[0].status,'complete');assert.equal(core.totalXP(app.state()),65);
});

test('Manual Watch check-in returns to the workout and preserves a labeled reading through backup',async()=>{
  const app=await harness();app.click('start',{workout:'homeA'});app.click('pulse',{context:'strength'});
  app.submit('pulse-form',{bpm:'130',context:'strength',age:'38'});
  assert.equal(app.state().pulseLogs.length,1);assert.match(app.element('#overlay-root').innerHTML,/No target pulse/);
  const restored=core.validateBackup(app.persisted());assert.equal(restored.profile.heartAge,38);assert.equal(restored.pulseLogs[0].bpm,130);
  const bad=app.persisted();bad.pulseLogs[0].bpm=900;assert.throws(()=>core.validateBackup(bad));
});


test('Connecting never uploads until explicit approval, and credentials stay outside app data',async()=>{
  let uploads=0,uploaded;
  const password='a long fake backup password',token='fake-token-do-not-use';
  const app=await harness(core.defaultState(),{readRepoBackup:async()=>null,writeRepoBackup:async(t,envelope,expected)=>{assert.equal(t,token);assert.equal(expected,null);uploads++;uploaded=envelope;return 'a'.repeat(40);}});
  await app.click('repo-open');await app.submit('repo-connect',{password,confirm:password,token});
  assert.equal(uploads,0);assert.match(app.element('#overlay-root').innerHTML,/REVIEW BEFORE UPLOAD/);
  assert.ok(!JSON.stringify(app.persisted()).includes(token));assert.ok(!JSON.stringify(app.connection()).includes(token));
  await app.click('repo-enable');assert.equal(uploads,1);
  const restored=await repo.decryptJSON(uploaded,password);assert.equal(restored.state.version,1);assert.equal(restored.token,undefined);
  assert.ok(!JSON.stringify(restored).includes(token));assert.ok(!JSON.stringify(restored).includes(password));
});
test('Repo restore decrypts and reviews before replacing local records',async()=>{
  const remote=core.defaultState();core.addMeal(remote,{name:'Test meal',grams:30});
  const password='a long fake backup password',envelope=await repo.encryptJSON({savedAt:'2026-12-02',state:remote},password);let uploads=0;
  const app=await harness(core.defaultState(),{readRepoBackup:async()=>({sha:'a'.repeat(40),envelope}),writeRepoBackup:async()=>{uploads++;}});
  await app.click('repo-open');await app.submit('repo-connect',{password,confirm:password,token:'fake-token'});
  await app.click('repo-restore');assert.equal(app.state().meals.length,0);assert.match(app.element('#overlay-root').innerHTML,/Restore your progress/);
  await app.click('confirm-import');assert.equal(app.state().meals[0].grams,30);assert.equal(uploads,0);
});

test('Coach onboarding requires actual answers, gates pain, and freezes a returning session through reload',async()=>{
  let app=await harness();await app.click('start',{workout:'gymA'});assert.match(app.element('#overlay-root').innerHTML,/Your goal. Your pace/);assert.equal(app.state().coaching,null);
  await app.submit('coach-profile',{background:'returning',limitations:'',proteinHabit:'grams'});assert.equal(app.state().coaching,null);
  await app.submit('coach-profile',{background:'returning',limitations:'none',proteinHabit:'meals',notes:''});assert.equal(app.state().coaching.proteinHabit,'meals');assert.match(app.element('#overlay-root').innerHTML,/What have you got today/);
  await app.submit('coach-ready',{energy:'ready',sleep:'normal',recovery:'okay',pain:'yes'});assert.equal(app.state().activeSession,null);assert.equal(app.persisted().coaching.lastCheck.readiness.pain,'yes');
  await app.submit('coach-ready',{energy:'ready',sleep:'poor',recovery:'okay',pain:'no'});assert.equal(app.state().activeSession.targets.legpress,2);assert.equal(app.state().activeSession.coach.reserve,3);
  app=await harness(app.persisted());await app.click('resume');assert.equal(app.state().activeSession.coach.readiness.sleep,'poor');assert.equal(app.state().activeSession.targets.legpress,2);
});
test('Coached player prescribes reps, undo restores prescribed load, and pain holds survive reload',async()=>{
  const initial=core.defaultState();initial.coaching={version:1,enabled:true,enrollment:'coach-test',enrolledAt:Date.now()-10000,goal:'balanced',background:'returning',limitations:'none',notes:'',proteinHabit:'grams'};
  initial.machines={'press-a':{...coach.configureMachine({label:'Leg press A',unit:'lb',min:10,max:200,step:5}),status:'ready',load:40,exerciseId:'legpress'}};initial.machineAssignments={legpress:'press-a'};
  let app=await harness(initial);await app.click('start',{workout:'gymA'});await app.submit('coach-ready',{energy:'ready',sleep:'normal',recovery:'okay',pain:'no'});await app.click('skip-exercise');
  assert.match(app.element('#overlay-root').innerHTML,/40 lb × 8 clean reps/);assert.match(app.element('#overlay-root').innerHTML,/About 3 reps left/);
  await app.log(8,40,'limit');assert.equal(app.state().activeSession.prescribedLoads.legpress,35);await app.click('undo-set');assert.equal(app.state().activeSession.prescribedLoads.legpress,40);assert.equal(app.state().activeSession.sets.length,0);
  await app.click('machine-pain');assert.equal(app.state().coachPain.length,1);assert.equal(app.state().machines['press-a'].painHold,true);
  app=await harness(app.persisted());assert.equal(app.state().coachPain[0].resolved,false);assert.equal(app.state().machines['press-a'].painHold,true);
});
test('A larger-pin review requires explicit approval and allows staying at the old load',async()=>{
  const s=core.defaultState();s.activeSession=core.createSession('gymA',1);s.activeSession.exerciseIds=[...data.LEGACY_PLANS.gymA];s.machines={'press-a':{...coach.configureMachine({label:'Leg press A',unit:'lb',min:10,max:200,step:5}),status:'ready',load:20,pendingLoad:25,exerciseId:'legpress'}};s.machineAssignments={legpress:'press-a'};
  const app=await harness(s);await app.click('resume');assert.match(app.element('#overlay-root').innerHTML,/20 → 25 lb/);
  await app.submit('machine-bridge',{approved:''});assert.equal(app.state().machines['press-a'].load,20);
  await app.click('machine-hold-load');assert.match(app.element('#overlay-root').innerHTML,/20 lb × 8 clean reps/);assert.equal(app.state().activeSession.bridgeHolds[0],'legpress');
});
test('Protein meal checks are reversible habits and do not invent grams or XP',async()=>{
  const app=await harness();await app.click('protein-check',{slot:'breakfast'});assert.equal(app.state().proteinChecks.length,1);assert.equal(core.proteinOn(app.state()),0);assert.equal(core.totalXP(app.state()),0);
  await app.click('protein-check',{slot:'breakfast'});assert.equal(app.state().proteinChecks.length,0);
});
test('Coach actions start the check-in directly and explain why saved visits do not count',async()=>{
  const initial=core.defaultState();initial.coaching={version:1,enabled:true,enrollment:'coach-test',enrolledAt:Date.now()-10000,goal:'balanced',background:'returning',limitations:'none',notes:'',proteinHabit:'grams'};
  const app=await harness(initial);assert.match(app.element('#app').innerHTML,/Progress &amp; reasons/);await app.click('coach-next');assert.match(app.element('#overlay-root').innerHTML,/What have you got today/);
  await app.click('coach-open');assert.match(app.element('#overlay-root').innerHTML,/Why 0 of 6 visits count/);assert.doesNotMatch(app.element('#overlay-root').innerHTML,/Choose my lift/);await app.click('coach-next');assert.match(app.element('#overlay-root').innerHTML,/coach-ready/);
});
test('Switching a coached machine drops an earned extra set before using a new load',async()=>{
  const s=core.defaultState();s.activeSession=core.createSession('gymA',1);s.activeSession.exerciseIds=[...data.LEGACY_PLANS.gymA];s.activeSession.coach={enrollment:'test-coach',phase:'build',visit:7,readiness:{energy:'ready',sleep:'normal',recovery:'okay',pain:'no'},gentle:false,reserve:2,raised:['legpress']};s.activeSession.targets.legpress=3;
  const m={...coach.configureMachine({label:'Leg press',unit:'lb',min:10,max:200,step:5}),status:'ready',load:100,exerciseId:'legpress'};s.machines={'press-a':m,'press-b':{...m,label:'Other leg press',load:20}};s.machineAssignments={legpress:'press-a'};s.activeSession.machineKeys={legpress:'press-a'};
  const app=await harness(s);await app.click('resume');await app.click('machine-change');await app.click('machine-use',{key:'press-b'});
  assert.equal(app.state().activeSession.targets.legpress,2);assert.equal(app.state().activeSession.coach.raised.length,0);assert.equal(app.state().activeSession.prescribedLoads.legpress,20);
});
test('Changing machine removes a newly introduced Thursday slot and caps an established one at one set',async()=>{
  for(const introduced of [true,false]){
    const s=core.defaultState(),v=core.createSession('gymC',1);s.activeSession=v;v.exerciseIds=['lateralMachine','easyrun'];v.targets={lateralMachine:introduced?1:2,easyrun:1};v.repRanges.lateralMachine={min:12,max:20};
    v.coach={enrollment:'test-coach',phase:'build',visit:7,readiness:{energy:'ready',sleep:'normal',recovery:'okay',pain:'no'},gentle:false,reserve:2,raised:['lateralMachine'],introduced:introduced?['lateralMachine']:[]};
    const m={...coach.configureMachine({label:'Lateral',unit:'lb',min:5,max:100,step:5}),status:'ready',load:20,exerciseId:'lateralMachine'};s.machines={'raise-a':m,'raise-b':{...m,label:'Other lateral'}};s.machineAssignments={lateralMachine:'raise-a'};v.machineKeys={lateralMachine:'raise-a'};
    const app=await harness(s);await app.click('resume');await app.click('machine-change');await app.click('machine-use',{key:'raise-b'});
    assert.equal(app.state().activeSession.coach.raised.length,0);
    if(introduced){assert.ok(!app.state().activeSession.exerciseIds.includes('lateralMachine'));assert.equal(app.state().activeSession.skipped.length,0);}else assert.equal(app.state().activeSession.targets.lateralMachine,1);
  }
});
