// What an invitation link opens (docs/CONTRACT.md). Given the link alone it says whom it is for. Given a password too, it
// sets it on the person's account, or makes the account, and uses the link up. Whoever calls has not signed in yet, so
// the link is all there is to go by.
import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { corsHeaders } from "npm:@supabase/supabase-js@2.118.0/cors";
import postgres from "npm:postgres@3.4.7";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false, idle_timeout: 5 });
const secretKey = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default;
const { admin } = createClient(Deno.env.get("SUPABASE_URL")!, secretKey, { auth: { persistSession: false } }).auth;

const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: corsHeaders });

/** At least 12 characters, and no more bytes than the account service keeps. */
const goodPassword = (password: unknown): password is string =>
  typeof password === "string" && [...password].length >= 12 && new TextEncoder().encode(password).length <= 72;

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const { token, password } = await request.json().catch(() => null) ?? {};
  const badLink = () => answer({ error: "bad_link" }, 404);
  if (typeof token !== "string" || !/^[0-9a-f]{32}$/.test(token)) return badLink();
  try {
    if (password === undefined) {
      const [person] = await sql`select name, email, projects from private.invited(${token})`;
      return person ? answer(person) : badLink();
    }
    if (!goodPassword(password)) return answer({ error: "bad_value" }, 400);

    // The link is gone only when the password is set: anything that fails below brings it back.
    return await sql.begin(async (tx) => {
      const [person] = await tx`select member_id, email, account_id from private.invited(${token})`;
      if (!person) return badLink();
      await tx`delete from grants.invitation where member_id = ${person.member_id}`;
      const { error } = person.account_id
        ? await admin.updateUserById(person.account_id, { password, email_confirm: true })
        : await admin.createUser({ email: person.email, password, email_confirm: true });
      if (error) throw error;
      return answer({});
    });
  } catch (error) {
    console.error(error);
    return answer({ error: "unknown" }, 500);
  }
});
