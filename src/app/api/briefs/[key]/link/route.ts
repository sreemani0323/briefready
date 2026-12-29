import { refuse, reply, withDatabase } from "@/lib/api";
import { clientLink, isKey } from "@/lib/db";

/** Makes the client's link, or returns the one the brief already has. */
export async function POST(_: Request, context: { params: Promise<{ key: string }> }) {
  const { key } = await context.params;
  if (!isKey(key)) return refuse(404, "missing");
  return withDatabase(async () => {
    const clientKey = await clientLink(key);
    return clientKey ? reply({ clientKey }) : refuse(404, "missing");
  });
}
