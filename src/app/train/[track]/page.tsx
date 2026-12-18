import {redirect} from "next/navigation";
import Practice from "@/components/Practice";
export default async function Training({params}:{params:Promise<{track:string}>}){
 if((await params).track!=="kangaroo")redirect("/train/kangaroo");
 return <Practice exam={false}/>;
}
