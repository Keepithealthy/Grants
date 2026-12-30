// Used once, on launch day, then removed: loads one exact file into an empty database. The file is confidential and stays
// out of the repository; its fingerprint below is what lets it in. Anything else is refused, and so is a second load.
import postgres from "npm:postgres@3.4.7";

const SIZE = 1770739;
const SHA256 = "1954a403a820150c0a1c27115f6abbaeccec2bfc10e3332732058d686ceb3ce3";

Deno.serve(async (req) => {
  // the gateway may drop the header; the fingerprint decides either way
  if (req.method !== "POST" || Number(req.headers.get("content-length") ?? SIZE) !== SIZE) return new Response("no", { status: 403 });
  const body = new Uint8Array(await req.arrayBuffer());
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", body)), (b) => b.toString(16).padStart(2, "0")).join("");
  if (hash !== SHA256) return new Response("no", { status: 403 });
  const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });
  try {
    const [row] = await sql`select private.import_facts(${new TextDecoder().decode(body)}::text::jsonb) as report
                            where not exists (select 1 from grants.item)`;
    return row ? Response.json(row.report) : new Response("already loaded", { status: 409 });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  } finally {
    await sql.end();
  }
});
