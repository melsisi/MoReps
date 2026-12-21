import {EXERCISES,WORKOUTS} from './data.mjs';
// Machine-specific coaching. Stack labels are not comparable between machines.
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function coachDate(now=Date.now()){const d=new Date(now);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export function validateMachine(m){
  return !!m&&typeof m.label==='string'&&m.label.length>0&&m.label.length<=100&&['lb','kg'].includes(m.unit)&&finite(m.min,0,1000)&&finite(m.max,m.min,2000)&&finite(m.step,.25,100)&&finite(m.load,m.min,m.max)&&typeof m.notes==='string'&&m.notes.length<=200&&['trial','ready','blocked'].includes(m.status)&&Number.isInteger(m.attempts)&&finite(m.attempts,0,10)&&Number.isInteger(m.wins)&&finite(m.wins,0,2)
    &&['provisional','painHold','checkedTrial'].every(k=>m[k]===undefined||typeof m[k]==='boolean')
    &&['pendingLoad','trialBase'].every(k=>m[k]===undefined||finite(m[k],m.min,m.max))
    &&(m.trialDate===undefined||/^\d{4}-\d{2}-\d{2}$/.test(m.trialDate))
    &&(m.trialsToday===undefined||Number.isInteger(m.trialsToday)&&finite(m.trialsToday,0,3));
}
export function machineLoad(m,steps){return Math.max(m.min,Math.min(m.max,Math.round((m.load+steps*m.step)*100)/100));}
export function configureMachine({label,unit,min,max,step,notes=''}){
  const m={label:String(label||'').trim(),unit,min,max,step,notes:String(notes).trim(),load:min,status:'trial',attempts:0,wins:0,updatedAt:Date.now()};
  if(!validateMachine(m))throw new Error('Check the machine name, units, minimum, maximum and pin increment.');
  return m;
}
export function trialMachine(m,{reps,effort,pain=false},now=Date.now(),{min=8,max=12}={}){
  if(!validateMachine(m)||m.status!=='trial'||!Number.isInteger(reps)||!finite(reps,1,30)||!['easy','target','limit'].includes(effort))throw new Error('Enter 1–30 controlled reps and choose how it felt.');
  if(pain)return {machine:{...m},message:'Stop this movement. Ask club staff to check your setup before trying again.',stop:true};
  const today=coachDate(now),trials=m.trialDate===today?(m.trialsToday??0):0;
  if(trials>=3||m.attempts>=3)throw new Error('Three trials are enough today. Continue on your next visit.');
  const next={...m,attempts:m.attempts+1,trialDate:today,trialsToday:trials+1,updatedAt:now};
  if(effort==='limit'||reps<min){next.load=m.trialBase??machineLoad(m,-1);next.status=m.load===m.min?'blocked':'ready';next.provisional=false;delete next.pendingLoad;delete next.trialBase;delete next.checkedTrial;return {machine:next,message:`Use ${next.load} ${m.unit} after resting. Keep about 3 good reps left while learning. If the minimum is too heavy, choose another machine with staff help.`,stop:true};}
  if(effort==='target'&&reps>=min||m.checkedTrial){next.status='ready';next.provisional=false;delete next.pendingLoad;delete next.trialBase;delete next.checkedTrial;return {machine:next,message:`Starting point saved: ${next.load} ${m.unit}. Rest before your working sets.`,stop:false};}
  if(m.attempts>=2||trials>=2||machineLoad(m,1)===m.load){next.status='ready';next.provisional=machineLoad(m,1)!==m.load;delete next.trialBase;return {machine:next,message:next.provisional?'Provisional load saved. Use it today; continue finding your starting point on your next visit.':'You reached the stack limit. Ask staff about a suitable alternative if this is still too easy.',stop:false};}
  next.load=machineLoad(m,1);return {machine:next,message:`Rest 2 minutes, then try ${next.load} ${m.unit} for ${min}–${max} controlled reps.`,stop:false};
}
export function recommendMachine(m,sets,{min=8,max=12}={}){
  if(!validateMachine(m)||m.status!=='ready'||!sets.length)return {machine:m,reason:'Complete a session at your saved load first.'};
  const working=sets.filter(s=>!s.warmup),next={...m,updatedAt:Date.now()};
  if(!working.length)return {machine:m,reason:'Warm-ups do not change your working load.'};
  if(m.painHold||working.some(s=>s.pain)){next.wins=0;return {machine:next,reason:'Pause this machine and check the cause of pain before returning.'};}
  if(m.provisional)return {machine:next,reason:'Starting load is provisional. Continue calibration on your next visit.'};
  if(working.some(s=>s.reps<min||s.effort==='limit')){next.load=machineLoad(m,-1);next.wins=0;return {machine:next,reason:'One increment lighter next session to protect controlled reps.'};}
  // Require two completed exposures at the same prescribed load, with every set at the top.
  const earned=working.every(s=>s.weight===m.load&&s.reps>=max&&['easy','target'].includes(s.effort));
  next.wins=earned?m.wins+1:0;
  if(next.wins>=2){const proposed=machineLoad(m,1);next.wins=0;
    if(proposed===m.load)return {machine:next,reason:'Stack limit reached. Keep controlled reps; ask staff about another suitable machine.'};
    if(m.load>0&&(proposed-m.load)/m.load<=.10){next.load=proposed;delete next.pendingLoad;return {machine:next,reason:'Two strong sessions: one small increment heavier next time.'};}
    next.pendingLoad=proposed;return {machine:next,reason:'Larger stack jump: review an approved next-pin trial or another machine before increasing.'};}
  return {machine:next,reason:earned?'Top reps reached. Repeat once before increasing.':'Keep this load and build clean reps toward the top of the range.'};
}

// These transparent coaching rules are conservative product heuristics, not a health assessment.
export function coachedVisits(state){
  const counted=new Set(coachVisitAudit(state).filter(v=>v.counted).map(v=>v.id));return state.sessions.filter(s=>counted.has(s.id));
}
export function coachVisitAudit(state){
  const c=state.coaching,dates=new Set();
  return state.sessions.map(s=>{
    const ids=(s.exerciseIds||WORKOUTS[s.workoutId]?.exerciseIds||[]).filter(id=>!EXERCISES[id]?.run);
    const missing=ids.filter(id=>s.sets.filter(v=>v.exerciseId===id&&!v.warmup).length<(s.targets?.[id]??2));
    let reason='Counts toward your six return visits.',counted=false;
    if(!c||s.coach?.enrollment!==c.enrollment||s.startedAt<c.enrolledAt)reason='Saved outside your current Coach enrollment.';
    else if(!s.sets.length)reason='No working sets were saved.';
    else if(s.status!=='complete'||missing.length)reason=missing.length?'Prescribed work unfinished: '+missing.map(id=>EXERCISES[id].short).join(', ')+'.':'Saved as a partial workout.';
    else if(ids.length<2)reason='Fewer than two strength movements in the saved plan.';
    else if(dates.has(s.date))reason='Another completed visit already counts for this day.';
    else{counted=true;dates.add(s.date);}
    return {id:s.id,date:s.date,workoutId:s.workoutId,counted,reason};
  });
}
export function coachPhase(state){const visits=coachedVisits(state).length;return {visits,returning:visits<6,label:visits<6?'Return & rebuild':'Build momentum'};}
export function validateReadiness(r){return r&&['ready','low'].includes(r.energy)&&['normal','poor'].includes(r.sleep)&&['okay','tired'].includes(r.recovery)&&['no','yes'].includes(r.pain);}
export function coachSession(state,s,readiness){
  if(!state.coaching?.enabled||!validateReadiness(readiness)||readiness.pain!=='no'||state.coaching.limitations!=='none')throw new Error('Review pain or restrictions before starting a coached workout.');
  const phase=coachPhase(state),gentle=readiness.energy==='low'||readiness.sleep==='poor'||readiness.recovery==='tired';
  const visits=coachedVisits(state),since=new Date(s.startedAt);since.setDate(since.getDate()-13);
  const recentDate=new Date(s.startedAt);recentDate.setDate(recentDate.getDate()-2);
  const classCaution=state.activities.filter(a=>a.date>=coachDate(recentDate)&&a.date<=s.date&&a.effort>=8).length>=2;
  const weekStart=new Date(s.startedAt);weekStart.setDate(weekStart.getDate()-6);
  const recoveryCaution=state.sessions.filter(v=>v.coach?.enrollment===state.coaching.enrollment&&v.date>=coachDate(weekStart)&&v.date<=s.date&&v.coach.gentle).length>=2;
  let budget=Math.max(0,2-visits.filter(v=>v.date>=coachDate(since)).reduce((n,v)=>n+(v.coach.raised?.length||0),0));
  s.coach={enrollment:state.coaching.enrollment,phase:phase.returning?'return':'build',visit:phase.visits+1,readiness:{...readiness},gentle,reserve:phase.returning||gentle?3:2,raised:[],introduced:[],classCaution,recoveryCaution};
  const allowed=!phase.returning&&!gentle&&!classCaution&&!recoveryCaution&&state.preferences.intensity!=='foundation';
  const clean=(id,slot=null)=>{
    const key=state.machineAssignments[id],m=state.machines[key];
    const history=visits.filter(v=>(!slot||v.workoutId===slot)&&v.sets.some(set=>set.exerciseId===id));
    return !!m&&!m.provisional&&!m.pendingLoad&&!m.painHold&&!(state.coachPain||[]).some(p=>!p.resolved&&p.exerciseId===id)&&history.length>=2&&history.slice(-2).every(v=>v.sets.filter(set=>set.exerciseId===id).every(set=>set.machineKey===key&&set.weight===m.load&&set.unit===m.unit&&['easy','target'].includes(set.effort)));
  };
  // The Thursday slot has its own volume history; machine/load history can still be shared.
  const thursday=visits.filter(v=>v.workoutId==='gymC'&&v.exerciseIds?.includes('lateralMachine'));
  if(s.workoutId==='gymC'&&!s.exerciseIds.includes('lateralMachine')&&(thursday.length||allowed&&budget>0&&clean('rearDeltMachine','gymC')&&clean('lateralMachine'))){
    s.exerciseIds.splice(s.exerciseIds.indexOf('easyrun')<0?s.exerciseIds.length:s.exerciseIds.indexOf('easyrun'),0,'lateralMachine');
    s.repRanges??={};s.repRanges.lateralMachine={min:12,max:20};if(!thursday.length){budget--;s.coach.raised.push('lateralMachine');s.coach.introduced.push('lateralMachine');}
  }
  const priority=[...s.exerciseIds].sort((a,b)=>Number(!!EXERCISES[b].shoulderPriority)-Number(!!EXERCISES[a].shoulderPriority));
  for(const id of priority){if(EXERCISES[id].run)continue;
    const e=EXERCISES[id],intro=s.workoutId==='gymC'&&id==='lateralMachine'?1:e.introSets??2;
    const exposures=visits.filter(v=>v.workoutId===s.workoutId&&v.sets.some(set=>set.exerciseId===id));
    const maxSets=Math.min(e.coachMaxSets??3,e.buildSets??e.sets),established=Math.max(intro,...exposures.map(v=>v.targets?.[id]??intro));
    let target=Math.min(maxSets,established);
    if(allowed&&budget>0&&target<maxSets&&clean(id,s.workoutId)&&!s.coach.raised.includes(id)){target++;budget--;s.coach.raised.push(id);}
    s.targets[id]=phase.returning||gentle||state.preferences.intensity==='foundation'?Math.min(intro,e.sets):target;
  }
  return s;
}
export function prepareMachine(m,now=Date.now()){
  if(!m.provisional||m.status!=='ready'||m.painHold||m.trialDate===coachDate(now))return m;
  const next=machineLoad(m,1);if(next===m.load)return {...m,provisional:false};
  return {...m,status:'trial',attempts:0,load:next,trialBase:m.load};
}
export function bridgeMachine(m,now=Date.now()){
  if(m.painHold||m.status!=='ready'||m.pendingLoad!==machineLoad(m,1)||m.pendingLoad<=m.load)throw new Error('This machine no longer needs that trial.');
  if(m.trialDate===coachDate(now)&&m.trialsToday>=3)throw new Error('Three trials are enough today. Review this on your next visit.');
  const next={...m,status:'trial',attempts:0,trialBase:m.load,load:m.pendingLoad,checkedTrial:true};delete next.pendingLoad;return next;
}
export function nextSetTarget(state,s,id){
  const e={...EXERCISES[id],...s.repRanges?.[id]},key=s.machineKeys?.[id]||state.machineAssignments[id],m=state.machines[key],load=s.prescribedLoads?.[id]??m?.load;
  const own=s.sets.filter(v=>v.exerciseId===id&&(!e.machine||v.machineKey===key)),previous=own.at(-1);
  const exposures=state.sessions.filter(v=>!s.coach||v.coach?.enrollment===s.coach.enrollment).map(v=>v.sets.filter(v=>v.exerciseId===id&&(!e.machine||v.machineKey===key&&v.unit===m?.unit&&v.weight===load)).sort((a,b)=>a.setNumber-b.setNumber)).filter(v=>v.length);
  const priorSlot=exposures.at(-1)?.find(v=>v.setNumber===own.length+1);
  const last=priorSlot||previous,sameLoad=!e.machine||last?.weight===load;
  let reps=e.min,reason='Start with controlled reps; learn this exact movement.';
  if(last&&sameLoad){const advance=last.effort==='easy'||!!priorSlot&&last.effort==='target';reps=Math.max(e.min,Math.min(e.max,last.reps+(advance?1:0)));reason=advance?'Aim for one more clean rep than this set last time, if your planned reserve stays intact.':last.effort==='limit'?'Take extra rest. Use the easier prescription; stop if form is still difficult.':'Repeat clean reps before adding more.';}
  if(previous&&(previous.effort==='limit'||previous.reps<e.min)){reps=e.min;reason='The last set was harder than planned. Rest longer and use the easier prescription.';}
  if(s.coach?.gentle){reps=e.min;reason='A gentler session today. Keep the target comfortable and skip the optional run if needed.';}
  if(m?.painHold||(state.coachPain||[]).some(p=>!p.resolved&&p.exerciseId===id)){return {reps:e.min,load,pause:true,reason:'This movement has a pain hold. Review it before lifting again.'};}
  return {reps,load,reason,reserve:s.coach?.reserve??(s.intensity==='build'?2:3)};
}
export const MUSCLE_GROUPS={chest:['chestmachine','floorpress','pushup'],back:['rowmachine','pulldown','row','ringrow','pulluptuck','assistpull'],quads:['legpress','legextension','squat','split','lunge','stepup','rotationlunge'],hamstrings:['legcurl','rdl','bstance','walkout'],shoulders:['lateralMachine','rearDeltMachine','shoulderMachine','overhead','lateral'],arms:['curlmachine','triceps','curl','altcurl'],calves:['calfmachine','calf'],core:['sideplank','deadbug','bear','suitcase','farmer']};
export function coachReview(state,now=Date.now()){
  const start=new Date(now);start.setHours(0,0,0,0);start.setDate(start.getDate()-6);const cutoff=coachDate(start);
  const sessions=state.sessions.filter(s=>s.date>=cutoff&&s.date<=coachDate(now)),sets=sessions.flatMap(s=>s.sets).filter(v=>!v.warmup);
  const muscles=Object.entries(MUSCLE_GROUPS).map(([name,ids])=>({name,sets:sets.filter(v=>ids.includes(v.exerciseId)).length}));
  const pain=(state.coachPain||[]).filter(p=>!p.resolved),recent=sessions.filter(s=>s.coach),tired=recent.filter(s=>s.coach.gentle).length;
  const comparable=Object.entries(state.machines).map(([key,m])=>{const exposures=state.sessions.filter(s=>s.status==='complete'&&s.coach?.enrollment===state.coaching?.enrollment).map(s=>({date:s.date,sets:s.sets.filter(v=>v.machineKey===key&&v.unit===m.unit)})).filter(s=>s.sets.length);
    const [a,b]=exposures.slice(-2);if(!a||!b||a.date===b.date)return null;const same=a.sets.every(v=>v.weight===a.sets[0].weight)&&b.sets.every(v=>v.weight===a.sets[0].weight)&&a.sets.length===b.sets.length;
    return same?{label:m.label,unit:m.unit,load:a.sets[0].weight,from:a.date,to:b.date,before:a.sets.reduce((n,v)=>n+v.reps,0),after:b.sets.reduce((n,v)=>n+v.reps,0)}:null;}).filter(Boolean);
  const weights=state.weights.filter(w=>w.date>=cutoff&&w.date<=coachDate(now));
  const activities=state.activities.filter(a=>a.date>=cutoff&&a.date<=coachDate(now)&&a.type!=='recovery');
  const message=state.coaching?.lastCheck?.readiness.pain==='yes'?'Your last check-in reported pain or unusual symptoms. Review the cause before returning to training.':pain.length?'A movement is on hold. Address that before chasing a new target.':tired>=2?'Several check-ins called for an easier day. Hold extra work and review class effort, food and recovery.':!recent.length?'Your first coached workouts will build the evidence. Missing logs are not missed effort.':coachPhase(state).returning?'Build your return visits with controlled reps. More work comes after repeatable sessions.':'Keep progressing clean reps on the same machines. No automatic extra sets beyond your saved plan.';
  const shoulderParts=[['Side shoulders',['lateralMachine','lateral']],['Rear shoulders',['rearDeltMachine']],['Overhead press',['shoulderMachine','overhead']]].map(([name,ids])=>({name,sets:sets.filter(v=>ids.includes(v.exerciseId)).length}));
  return {shoulderParts,muscles,comparable,message,activities,completed:sessions.filter(s=>s.status==='complete').length,average:weights.length?Math.round(weights.reduce((n,w)=>n+w.value,0)/weights.length*10)/10:null,weightDays:weights.length};
}

export function classTimeFits(start,duration){const parts=/^(\d{2}):(\d{2})$/.exec(start);if(!parts)return false;const h=Number(parts[1]),m=Number(parts[2]);if(h>23||m>59||!finite(duration,1,180))return false;const t=h*60+m;return (t===600||t>=675)&&t>=600&&t+duration<=785;}

export function aerobicRange(age){if(!Number.isInteger(age)||!finite(age,13,100))return null;return {low:Math.round((220-age)*.5),high:Math.round((220-age)*.7)};}
export function pulseGuidance(context,bpm,age){
  if(!finite(bpm,30,250)||!Number.isInteger(bpm))throw new Error('Enter a whole Watch reading between 30 and 250 bpm.');
  if(bpm>=200)return 'Pause, rest and recheck the reading. If this is unexpected or persists, seek medical advice. Chest pain, faintness or unusual breathlessness need prompt medical attention.';
  if(context==='strength')return 'No target pulse for this lift. Let breathing settle before the next set; use prescribed reps, load and effort to guide strength work.';
  if(context==='class')return 'Follow the instructor and scale effort to how you feel. Heat can raise pulse independently of pace; a reading alone cannot confirm safety.';
  const range=aerobicRange(age);
  if(!range)return 'Keep the run easy enough to talk in sentences. Add your age for an approximate moderate aerobic reference range.';
  if(bpm>range.high)return 'Above the estimated moderate aerobic guide. Ease into a walk and recheck; personal heart-rate ranges can differ from this estimate.';
  if(bpm<range.low)return 'Below the estimated moderate guide. Stay comfortable; you do not need to speed up just to chase a pulse number.';
  return 'Within the estimated moderate aerobic guide. Keep a conversational pace; this estimate is not a guarantee of safety.';
}
