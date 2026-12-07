"use client";

import { useEffect, useState } from "react";
import { emptyStudyLog, readStudyLog, studyStats, studyDay, goalMet, STUDY_GOAL_EVENT } from "@/lib/study-goals";

export default function StudyGoalsCard({scope,language}:{scope:string;language:string}){
  const hi=/hindi|हिन्दी|हिंदी/i.test(language);
  const t=(en:string,h:string)=>hi?h:en;
  const [log,setLog]=useState(emptyStudyLog);
  const [today,setToday]=useState("");
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    const refresh=()=>{setLog(readStudyLog(scope));setToday(studyDay());setReady(true);};
    refresh();
    window.addEventListener(STUDY_GOAL_EVENT,refresh);
    window.addEventListener("storage",refresh);
    window.addEventListener("focus",refresh);
    document.addEventListener("visibilitychange",refresh);
    const interval=window.setInterval(refresh,60000);
    return ()=>{window.removeEventListener(STUDY_GOAL_EVENT,refresh);window.removeEventListener("storage",refresh);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);window.clearInterval(interval);};
  },[scope]);
  if(!ready||!today)return null;
  const stats=studyStats(log,today);
  const met=goalMet(stats.today);
  const badges=[
    {icon:"🌱",name:t("First milestone","पहली उपलब्धि"),earned:stats.goalDays>=1},
    {icon:"📚",name:t("3 study days","3 अध्ययन दिवस"),earned:stats.goalDays>=3},
    {icon:"⭐",name:t("7 study days","7 अध्ययन दिवस"),earned:stats.goalDays>=7},
    {icon:"🏅",name:t("30 study days","30 अध्ययन दिवस"),earned:stats.goalDays>=30},
  ];
  const tile={background:"#f8f7ff",border:"1px solid #e5e0f5",borderRadius:10,padding:10,minWidth:0};
  return <section aria-label={t("My study goals","मेरा अध्ययन लक्ष्य")} style={{background:"#fff",color:"#17213b",border:"1px solid #ddd8ef",borderRadius:14,padding:14,margin:"12px 0"}}>
    <h3 style={{margin:"0 0 6px"}}>🎯 {t("My daily study goal","मेरा दैनिक अध्ययन लक्ष्य")}</h3>
    <p style={{fontSize:13,margin:"0 0 10px"}}>{t("Get answers to 3 study questions or finish 1 quiz. Earn 10 study points once per day. Take breaks whenever you need.","3 अध्ययन प्रश्नों के उत्तर पाएँ या 1 क्विज़ पूरा करें। दिन में एक बार 10 अध्ययन अंक मिलेंगे। जरूरत के अनुसार आराम करें।")}</p>
    <div style={{...tile,marginBottom:10}}>
      <strong>{met?t("✓ Today's goal complete","✓ आज का लक्ष्य पूरा"):t("Today's progress","आज की प्रगति")}</strong>
      <div style={{display:"flex",justifyContent:"space-between",gap:8,fontSize:13,marginTop:8}}>
        <span>{t("Questions","प्रश्न")}: {stats.today.doubts}/3</span>
        <span>{t("Quiz","क्विज़")}: {stats.today.quiz?1:0}/1</span>
      </div>
      <div role="progressbar" aria-label={t("Daily goal","दैनिक लक्ष्य")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={met?100:Math.round(stats.today.doubts/3*100)} style={{height:8,background:"#e8e4f4",borderRadius:8,marginTop:8}}>
        <div style={{height:8,borderRadius:8,background:"#6046dd",width:(met?100:stats.today.doubts/3*100)+"%"}}/>
      </div>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:6}}>
      {[[t("Day streak","लगातार दिन"),stats.streak],[t("Best streak","सर्वश्रेष्ठ क्रम"),stats.best],[t("Study points","अध्ययन अंक"),stats.points]].map(([label,value])=><div key={label} style={tile}><small style={{fontSize:11}}>{label}</small><strong style={{display:"block",fontSize:23}}>{value}</strong></div>)}
    </div>
    <h4 style={{margin:"16px 0 8px"}}>{t("Last 7 days","पिछले 7 दिन")} · {stats.week.filter(d=>d.met).length}/7 {t("goals","लक्ष्य")}</h4>
    <div style={{display:"grid",gridTemplateColumns:"repeat(7,minmax(0,1fr))",gap:4}}>
      {stats.week.map(d=><div key={d.date} aria-label={d.date+" "+(d.met?t("Complete","पूरा"):t("Not complete","अधूरा"))} style={{textAlign:"center",fontSize:11,padding:"8px 0",borderRadius:8,background:d.met?"#e9e4ff":"#f4f4f6",color:"#33256d"}}><strong style={{display:"block",fontSize:15}}>{d.met?"✓":"·"}</strong>{new Intl.DateTimeFormat(hi?"hi-IN":"en-IN",{weekday:"short",timeZone:"UTC"}).format(new Date(d.date+"T00:00:00Z"))}</div>)}
    </div>
    <p style={{fontSize:12,margin:"8px 0"}}>{t("Questions answered (up to 3/day)","उत्तर मिले प्रश्न (अधिकतम 3/दिन)")}: {stats.week.reduce((n,d)=>n+d.doubts,0)} · {t("Quiz days","क्विज़ वाले दिन")}: {stats.week.filter(d=>d.quiz).length}</p>
    <h4 style={{margin:"14px 0 8px"}}>{t("Achievement badges","उपलब्धि बैज")}</h4>
    <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:6}}>
      {badges.map(b=><div key={b.name} style={{...tile,opacity:b.earned?1:0.68,fontSize:12}}><span aria-hidden="true">{b.icon} </span><strong>{b.name}</strong><small style={{display:"block",marginTop:4}}>{b.earned?t("Earned","प्राप्त"):t("Not yet earned","अभी प्राप्त नहीं")}</small></div>)}
    </div>
    <p style={{fontSize:11,color:"#555",margin:"10px 0 0"}}>{t("Private progress saved in this browser for this profile. No cash value or public leaderboard. A missed day never removes earned points.","निजी प्रगति इस प्रोफ़ाइल के लिए इसी ब्राउज़र में सहेजी जाती है। अंक का नकद मूल्य या सार्वजनिक लीडरबोर्ड नहीं है। एक दिन छूटने पर पुराने अंक नहीं घटते।")}</p>
  </section>;
}
