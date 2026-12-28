import { Workspace } from "@/components/Workspace";
import { modelReady } from "@/lib/model";

export default function Page() {
  return <Workspace ai={modelReady()} />;
}
