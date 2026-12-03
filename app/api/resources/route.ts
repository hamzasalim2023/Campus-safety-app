import { json } from "@/lib/server/http";
import { RESOURCES } from "@/lib/resources";

export async function GET() {
  return json({ resources: RESOURCES });
}
