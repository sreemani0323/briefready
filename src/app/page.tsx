import { Workspace } from "@/components/Workspace";
import { databaseReady } from "@/lib/db";
import { modelReady } from "@/lib/model";

export default function Page() {
  return <Workspace ai={modelReady()} saving={databaseReady()} />;
}
