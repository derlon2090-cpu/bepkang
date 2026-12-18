import type {Page} from "./sources";
export async function readPages(file:File){
 if(file.size>20000000) throw Error("الحد الأقصى لكل مرجع 20 ميغابايت.");
 if(/\.txt$/i.test(file.name))return [{name:file.name,page:1,text:await file.text()}];
 const pdf=await import("pdfjs-dist");
 pdf.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
 const doc=await pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;
 const pages:Page[]=[];
 try{
 if(doc.numPages>250)throw Error("قسّم الملف إلى أجزاء من 250 صفحة أو أقل.");
 for(let i=1;i<=doc.numPages;i++){
 const page=await doc.getPage(i);
 const content=await page.getTextContent();
 pages.push({name:file.name,page:i,text:content.items.map(x=>"str" in x?x.str:"").join(" ").trim()});
 page.cleanup();
 }
 return pages;
 }finally{await doc.destroy()}
}
