import Workspace from "@/components/app/Workspace";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string }>;
}) {
  const { preset } = await searchParams;
  return (
    <Workspace
      key={preset ?? "single"}
      mode="Create stream"
      vesting={preset === "vesting"}
      program={
        preset === "grants" || preset === "recurring" || preset === "batch"
          ? preset
          : undefined
      }
      payroll={preset === "payroll"}
    />
  );
}
