export type StudyDay = { doubts: number; quiz: boolean };
export type StudyLog = { days: Record<string, StudyDay>; quizIds: string[] };
export const STUDY_GOAL_EVENT = "genz-study-goal-updated";
export const emptyStudyLog = (): StudyLog => ({days:{},quizIds:[]});

export function studyDay(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit" }).formatToParts(date);
  const part = (type:string) => parts.find(p=>p.type===type)?.value || "";
  return part("year")+"-"+part("month")+"-"+part("day");
}
export function shiftDay(day:string, delta:number) {
  const date=new Date(day+"T00:00:00Z");
  date.setUTCDate(date.getUTCDate()+delta);
  return date.toISOString().slice(0,10);
}
export function goalMet(day?:StudyDay) {
  return !!day && (day.doubts>=3 || day.quiz);
}
export function studyStats(log:StudyLog,today=studyDay()) {
  const days=Object.keys(log.days).filter(d=>d<=today && goalMet(log.days[d])).sort();
  let streak=0;
  let cursor=goalMet(log.days[today])?today:shiftDay(today,-1);
  while(goalMet(log.days[cursor])) {streak++;cursor=shiftDay(cursor,-1);}
  let best=0, run=0, previous="";
  for(const day of days){
    run=previous && shiftDay(previous,1)===day?run+1:1;
    best=Math.max(best,run);previous=day;
  }
  const week=Array.from({length:7},(_,i)=>{
    const date=shiftDay(today,i-6);
    return {date,...(log.days[date]||{doubts:0,quiz:false}),met:goalMet(log.days[date])};
  });
  return {streak,best,points:days.length*10,goalDays:days.length,week,today:log.days[today]||{doubts:0,quiz:false}};
}
function storageKey(scope:string){return "genz-private-study-goal-v1:"+scope;}
export function readStudyLog(scope:string):StudyLog {
  try{
    const raw=JSON.parse(localStorage.getItem(storageKey(scope))||"{}");
    const days:Record<string,StudyDay>={};
    for(const [date,value] of Object.entries(raw.days||{})){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!value||typeof value!=="object")continue;
      const d=value as StudyDay;
      if(!Number.isFinite(Date.parse(date+"T00:00:00Z")))continue;
      days[date]={doubts:Math.min(3,Math.max(0,Math.floor(Number(d.doubts)||0))),quiz:d.quiz===true};
    }
    return {days,quizIds:Array.isArray(raw.quizIds)?raw.quizIds.filter((id:unknown)=>typeof id==="string").slice(-400):[]};
  }catch{return emptyStudyLog();}
}
export function recordStudyActivity(scope:string, kind:"doubt"|"quiz", quizId?:string) {
  if(kind==="quiz"&&!quizId)return;
  try{
    const log=readStudyLog(scope);
    if(kind==="quiz"&&log.quizIds.includes(quizId!))return;
    const date=studyDay();
    const current=log.days[date]||{doubts:0,quiz:false};
    log.days[date]=kind==="doubt"?{...current,doubts:Math.min(3,current.doubts+1)}:{...current,quiz:true};
    if(kind==="quiz")log.quizIds=[...log.quizIds,quizId!].slice(-400);
    localStorage.setItem(storageKey(scope),JSON.stringify(log));
    window.dispatchEvent(new Event(STUDY_GOAL_EVENT));
  }catch{/* Storage may be unavailable. Never interrupt a study response. */}
}
