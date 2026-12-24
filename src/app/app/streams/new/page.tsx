import Workspace from "@/components/app/Workspace";
export default async function Page({searchParams}:{searchParams:Promise<{preset?:string}>}){
 const vesting=(await searchParams).preset==="vesting";
 return <Workspace key={String(vesting)} mode="Create stream" vesting={vesting}/>;
}
