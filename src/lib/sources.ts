import {bank,digits} from "./kangaroo";
export type Page={name:string,page:number,text:string};
export function clean(s:string){return digits(s).normalize("NFKC").replace(/[ـً-ْ]/g,"").replace(/\s+/g," ").trim()}
export function compare(query:string,pages:Page[]){
 const q=clean(query);
 const words=[...new Set(q.split(/[^\p{L}\p{N}]+/u).filter(Boolean))];
 return pages.map(p=>{
  const content=clean(p.text);
  let pos=q.length>=12?content.indexOf(q):-1;
  while(pos>=0&&(/[\p{L}\p{N}]/u.test(content[pos-1]??"")||/[\p{L}\p{N}]/u.test(content[pos+q.length]??"")))pos=content.indexOf(q,pos+1);
  const tokens=new Set(content.split(/[^\p{L}\p{N}]+/u));
  const hits=words.filter(w=>tokens.has(w));
  const exact=q.length>=12&&pos>=0;
  if(!hits.length&&!exact)return {name:p.name,page:p.page,exact,excerpt:"",score:0};
  const start=Math.max(0,(exact?pos:content.indexOf(hits.sort((a,b)=>b.length-a.length)[0]))-100);
  return {name:p.name,page:p.page,exact,excerpt:content.slice(start,start+550),score:exact?2:hits.length/Math.max(1,words.length)};
 }).filter(x=>x.exact||words.length>=3&&x.score>=.55).sort((a,b)=>b.score-a.score).slice(0,3)
}
export const examples=bank.map(x=>({name:x.source,page:0,text:x.prompt+" "+x.steps.join(" ")}));
