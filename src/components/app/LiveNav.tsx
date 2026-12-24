"use client";
import {Coins,Settings} from "lucide-react";
import Link from "next/link";
import {usePathname} from "next/navigation";
const links=["Overview","Streams","Launch","Insights","Activity","Assets","Settings"];
export default function LiveNav(){
 const path=usePathname();
 return <nav aria-label="Live workspace">{links.map((name,i)=>{
   const href=i?"/app/"+name.toLowerCase():"/app";
   return <Link title={name} aria-label={name} key={name} href={href} aria-current={(path===href||(i===1||i===2)&&path.startsWith(href+"/"))?"page":undefined}>{name==="Assets"?<Coins/>:name==="Settings"?<Settings/>:name}</Link>
 })}</nav>
}
