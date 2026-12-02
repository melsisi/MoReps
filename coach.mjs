// Machine-specific coaching. Stack labels are not comparable between machines.
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function validateMachine(m){
  return !!m&&typeof m.label==='string'&&m.label.length>0&&m.label.length<=100&&['lb','kg'].includes(m.unit)&&finite(m.min,0,1000)&&finite(m.max,m.min,2000)&&finite(m.step,.25,100)&&finite(m.load,m.min,m.max)&&typeof m.notes==='string'&&m.notes.length<=200&&['trial','ready','blocked'].includes(m.status)&&Number.isInteger(m.attempts)&&finite(m.attempts,0,10)&&Number.isInteger(m.wins)&&finite(m.wins,0,2);
}
export function machineLoad(m,steps){return Math.max(m.min,Math.min(m.max,Math.round((m.load+steps*m.step)*100)/100));}
export function configureMachine({label,unit,min,max,step,notes=''}){
  const m={label:String(label||'').trim(),unit,min,max,step,notes:String(notes).trim(),load:min,status:'trial',attempts:0,wins:0,updatedAt:Date.now()};
  if(!validateMachine(m))throw new Error('Check the machine name, units, minimum, maximum and pin increment.');
  return m;
}
export function trialMachine(m,{reps,effort,pain=false}){
  if(!validateMachine(m)||m.status!=='trial'||!Number.isInteger(reps)||!finite(reps,1,30)||!['easy','target','limit'].includes(effort))throw new Error('Enter 1–30 controlled reps and choose how it felt.');
  if(pain)return {machine:{...m},message:'Stop this movement. Ask club staff to check your setup before trying again.',stop:true};
  const next={...m,attempts:m.attempts+1,updatedAt:Date.now()};
  if(effort==='limit'||reps<8){next.load=machineLoad(m,-1);next.status=m.load===m.min?'blocked':'ready';return {machine:next,message:`Use ${next.load} ${m.unit} next time. Keep about 3 good reps left while learning. If the minimum is too heavy, use another machine with staff help.`,stop:true};}
  if(effort==='target'&&reps>=8){next.status='ready';return {machine:next,message:`Starting point saved: ${next.load} ${m.unit}. Rest before your working sets.`,stop:false};}
  if(m.attempts>=2||machineLoad(m,1)===m.load){next.status='ready';return {machine:next,message:'Keep this conservative starting load today. We will adjust from your working sets.',stop:false};}
  next.load=machineLoad(m,1);return {machine:next,message:`Rest 2 minutes, then try ${next.load} ${m.unit} for 8–12 controlled reps.`,stop:false};
}
export function recommendMachine(m,sets,{min=8,max=12}={}){
  if(!validateMachine(m)||m.status!=='ready'||!sets.length)return {machine:m,reason:'Complete a session at your saved load first.'};
  const working=sets.filter(s=>!s.warmup),next={...m,updatedAt:Date.now()};
  if(!working.length)return {machine:m,reason:'Warm-ups do not change your working load.'};
  if(working.some(s=>s.pain)){next.wins=0;return {machine:next,reason:'Pause this machine and check the cause of pain before returning.'};}
  if(working.some(s=>s.reps<min||s.effort==='limit')){next.load=machineLoad(m,-1);next.wins=0;return {machine:next,reason:'One increment lighter next session to protect controlled reps.'};}
  // Require two completed exposures at the same prescribed load, with every set at the top.
  const earned=working.every(s=>s.weight===m.load&&s.reps>=max&&['easy','target'].includes(s.effort));
  next.wins=earned?m.wins+1:0;
  if(next.wins>=2){const proposed=machineLoad(m,1);next.wins=0;
    if(m.load>0&&(proposed-m.load)/m.load<=.10){next.load=proposed;return {machine:next,reason:'Two strong sessions: one small increment heavier next time.'};}
    return {machine:next,reason:'The next stack jump exceeds 10%. Keep this load; ask staff about an approved smaller increment.'};}
  return {machine:next,reason:earned?'Top reps reached. Repeat once before increasing.':'Keep this load and build clean reps toward the top of the range.'};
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
