"use client";
import {useEffect,useState} from "react";
import {digits,exercise,grades} from "@/lib/kangaroo";

export default function Practice({exam}:{exam:boolean}){
 const [level,setLevel]=useState(1),[index,setIndex]=useState(0),[answers,setAnswers]=useState<Record<number,string>>({});
 const [end,setEnd]=useState(0),[seconds,setSeconds]=useState(4500),[done,setDone]=useState(false),[seen,setSeen]=useState<number[]>([]);
 const count=exam&&level!==4?24:30;
 const q=exercise(level,index),value=answers[index]??"",review=done||seen.includes(index);
 const list=Array.from({length:count},(_,i)=>i);
 const retry=list.find(i=>i!==index&&i%6===index%6&&!seen.includes(i)&&!answers[i]);
 useEffect(()=>{
 if(!end||done)return;
 const interval=setInterval(()=>{const left=Math.max(0,Math.ceil((end-Date.now())/1000));setSeconds(left);if(!left)setDone(true)},1000);
 return()=>clearInterval(interval)
 },[end,done]);
 function reset(){setDone(false);setSeen([]);setIndex(0);setAnswers({});setEnd(0);setSeconds(4500)}
 return <main className="studio"><span className="eyeline">كانجارو الرياضيات</span><h1>{exam?"اختبار تجريبي":"تدريب المهارات"}</h1>
 <div className="tools">{grades.map((g,i)=><button disabled={!!end} key={g} aria-pressed={i===level} onClick={()=>{reset();setLevel(i)}}>الصفوف <bdi>{g}</bdi></button>)}</div>
 {exam&&!end?<div className="paper"><h2>{count} سؤالًا في 75 دقيقة</h2><p>اكتب العدد فقط. يمكنك مراجعة إجاباتك قبل التسليم.</p><button className="btn" onClick={()=>setEnd(Date.now()+4500000)}>ابدأ الاختبار</button></div>:
 <section className="lesson"><article className="paper"><span className="eyeline">{index+1} / {count}　·　{q.category}</span><h2>{q.prompt}</h2>
 <input className="entry" disabled={review} value={value} placeholder="اكتب العدد فقط" aria-label="إجابتك" inputMode="numeric" onChange={e=>setAnswers({...answers,[index]:e.target.value})}/>
 <div className="tools"><button disabled={!index} onClick={()=>setIndex(index-1)}>السابق</button>{!exam&&!review&&<button disabled={!value.trim()} onClick={()=>setSeen([...seen,index])}>تحقق</button>}<button disabled={index===count-1} onClick={()=>setIndex(index+1)}>التالي</button></div>
 {review&&<div key={index} className="reveal"><b>{digits(value)===q.answer?"أحسنت، إجابتك صحيحة":"الإجابة الصحيحة "+q.answer}</b>{q.steps.map((s,i)=><p className="reveal" style={{animationDelay:i*.18+"s"}} key={s}>{i+1}. {s}</p>)}<p dir="ltr">{q.formula} = {q.answer}</p><small>{q.source}</small>{!exam&&!done&&digits(value)!==q.answer&&retry!==undefined&&<div className="tools"><button onClick={()=>setIndex(retry)}>تدرّب على نفس المهارة</button></div>}</div>}</article>
 <aside className="paper">{exam&&!done&&<h2>المتبقي <bdi>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</bdi></h2>}
 <h3>{done?"النتيجة "+list.filter(i=>digits(answers[i]??"")===exercise(level,i).answer).length+" من "+count:"أجبت عن "+Object.values(answers).filter(a=>a.trim()).length+" من "+count}</h3>
 <div className="tools">{list.map(i=><button aria-current={index===i} aria-pressed={!!answers[i]?.trim()} key={i} onClick={()=>setIndex(i)}>{i+1}</button>)}</div>
 <button className="btn" onClick={()=>{if(done)reset();else if(window.confirm("إنهاء الجلسة وعرض النتيجة؟"))setDone(true)}}>{done?"جلسة جديدة":"تسليم الإجابات"}</button></aside></section>}</main>
}
