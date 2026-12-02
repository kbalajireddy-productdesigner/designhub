/**
 * Gate A: two seeded orgs cannot read or write each other's rows in any table.
 * Also covers guest (client) scoping, the lifecycle state machine and audit writes.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, createUser, pool, probe, rejects } from "./helpers";

type Ids = Record<string, string>;
const u: Ids = {};
const o: Ids = {};
const p: Ids = {};
const r: Ids = {};

beforeAll(async () => {
  for (const [k, email] of Object.entries({
    aAdmin: "admin@a.test", aManager: "manager@a.test", aDesigner: "designer@a.test",
    aRequester: "requester@a.test", aRequester2: "requester2@a.test", aGuest: "client@a.test",
    bAdmin: "admin@b.test", bRequester: "requester@b.test",
  })) u[k] = await createUser(email, k);

  o.a = await asUser(u.aAdmin, async (c) =>
    (await c.query("select create_organisation('Acme Design', 'acme', 'ACM') id")).rows[0].id);
  o.b = await asUser(u.bAdmin, async (c) =>
    (await c.query("select create_organisation('Beta Studio', 'beta', 'BET') id")).rows[0].id);

  await asUser(u.aAdmin, async (c) => {
    for (const [k, role] of [["aManager", "manager"], ["aDesigner", "designer"],
      ["aRequester", "requester"], ["aRequester2", "requester"], ["aGuest", "guest"]] as const)
      await c.query("insert into organisation_memberships (org_id, user_id, role) values ($1,$2,$3)", [o.a, u[k], role]);
    p.a1 = (await c.query("insert into projects (org_id, name, client_name) values ($1,'Client launch','Client Co') returning id", [o.a])).rows[0].id;
    p.a2 = (await c.query("insert into projects (org_id, name) values ($1,'Internal rebrand') returning id", [o.a])).rows[0].id;
    await c.query("insert into project_memberships (org_id, project_id, user_id, project_role) values ($1,$2,$3,'approver')", [o.a, p.a1, u.aGuest]);
    await c.query("insert into groups (org_id, kind, name) values ($1,'department','Marketing')", [o.a]);
  });
  await asUser(u.bAdmin, async (c) => {
    await c.query("insert into organisation_memberships (org_id, user_id, role) values ($1,$2,'requester')", [o.b, u.bRequester]);
    p.b1 = (await c.query("insert into projects (org_id, name) values ($1,'Beta secret project') returning id", [o.b])).rows[0].id;
    await c.query("insert into groups (org_id, kind, name) values ($1,'team','Beta team')", [o.b]);
    await c.query("insert into invitations (org_id, email, role, token_hash) values ($1,'x@b.test','requester','deadbeef')", [o.b]);
  });

  const mk = async (user: string, org: string, title: string, project: string | null = null) =>
    asUser(user, async (c) => (await c.query(
      "insert into design_requests (org_id, project_id, title, requester_id) values ($1,$2,$3,$4) returning id",
      [org, project, title, user])).rows[0].id as string);
  r.aOwn = await mk(u.aRequester, o.a, "Webinar social posts");
  r.aOther = await mk(u.aRequester2, o.a, "Sales deck refresh");
  r.aInternal = await mk(u.aRequester, o.a, "Rebrand moodboard", p.a2);
  r.aClient = await mk(u.aManager, o.a, "Client landing page", p.a1);
  r.bReq = await mk(u.bRequester, o.b, "Beta confidential brief", p.b1);
  await asUser(u.bRequester, (c) => c.query("select transition_request($1,'submitted')", [r.bReq]));
});

afterAll(() => pool.end());

describe("schema guarantees", () => {
  it("every table in public has row level security enabled", async () => {
    const { rows } = await pool.query(
      "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
    expect(rows.map((x) => x.relname)).toEqual([]);
  });

  it("anonymous users can read nothing", async () => {
    const { rows } = await pool.query(
      "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'");
    for (const { relname } of rows) {
      const n = await asUser(null, async (c) => {
        await c.query("set local role anon");
        try { return (await c.query(`select count(*)::int n from public.${relname}`)).rows[0].n; }
        catch { return 0; } // permission denied also counts as no access
      });
      expect(n, relname).toBe(0);
    }
  });
});

describe("Gate A: cross-tenant isolation", () => {
  const orgAUsers = ["aAdmin", "aManager", "aDesigner", "aRequester", "aGuest"];

  it("org A users see zero org B rows in every tenant table", async () => {
    const { rows: tables } = await pool.query(`
      select c.relname from pg_class c join pg_attribute a on a.attrelid = c.oid
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attname = 'org_id'`);
    expect(tables.length).toBeGreaterThanOrEqual(8);
    for (const who of orgAUsers) {
      for (const { relname } of tables) {
        const n = await asUser(u[who], async (c) =>
          (await c.query(`select count(*)::int n from public.${relname} where org_id = $1`, [o.b])).rows[0].n);
        expect(n, `${who} reading ${relname}`).toBe(0);
      }
      const orgs = await asUser(u[who], async (c) => (await c.query("select id from organisations")).rows.map((x) => x.id));
      expect(orgs).toEqual([o.a]);
      const profs = await asUser(u[who], async (c) =>
        (await c.query("select id from profiles where id = any($1)", [[u.bAdmin, u.bRequester]])).rows);
      expect(profs, `${who} reading org B profiles`).toEqual([]);
    }
  });

  it("the org B rows exist (so the zero counts above are meaningful)", async () => {
    const { rows } = await pool.query("select count(*)::int n from design_requests where org_id = $1", [o.b]);
    expect(rows[0].n).toBe(1);
  });

  it("org A admin cannot write into org B", async () => {
    const a = u.aAdmin;
    await rejects(probe(a, (c) => c.query("insert into projects (org_id, name) values ($1,'x')", [o.b])));
    await rejects(probe(a, (c) => c.query("insert into groups (org_id, kind, name) values ($1,'team','x')", [o.b])));
    await rejects(probe(a, (c) => c.query("insert into organisation_memberships (org_id, user_id, role) values ($1,$2,'admin')", [o.b, a])));
    await rejects(probe(a, (c) => c.query("insert into invitations (org_id, email, role, token_hash) values ($1,'e@x.test','admin','h')", [o.b])));
    await rejects(probe(a, (c) => c.query("insert into design_requests (org_id, title, requester_id) values ($1,'x',$2)", [o.b, a])));
  });

  it("org A admin cannot attach its rows to org B parents (composite FKs)", async () => {
    const msg = await rejects(probe(u.aAdmin, (c) =>
      c.query("insert into design_requests (org_id, project_id, title, requester_id) values ($1,$2,'x',$3)", [o.a, p.b1, u.aAdmin])));
    expect(msg).toMatch(/foreign key/);
    await rejects(probe(u.aAdmin, (c) =>
      c.query("insert into project_memberships (org_id, project_id, user_id) values ($1,$2,$3)", [o.a, p.b1, u.aDesigner])));
  });

  it("org A admin updates and deletes affect zero org B rows", async () => {
    const counts = await probe(u.aAdmin, async (c) => [
      (await c.query("update projects set name = 'pwned' where org_id = $1", [o.b])).rowCount,
      (await c.query("update design_requests set title = 'pwned' where org_id = $1", [o.b])).rowCount,
      (await c.query("update organisation_memberships set role = 'guest' where org_id = $1", [o.b])).rowCount,
      (await c.query("delete from groups where org_id = $1", [o.b])).rowCount,
      (await c.query("delete from projects where org_id = $1", [o.b])).rowCount,
    ]);
    expect(counts).toEqual([0, 0, 0, 0, 0]);
  });

  it("org A users cannot transition an org B request", async () => {
    for (const who of ["aAdmin", "aManager"]) {
      const msg = await rejects(probe(u[who], (c) => c.query("select transition_request($1,'accepted')", [r.bReq])));
      expect(msg).toMatch(/not found/i);
    }
  });
});

describe("roles inside one org", () => {
  const visible = (who: string) =>
    asUser(u[who], async (c) => (await c.query("select id from design_requests order by created_at")).rows.map((x) => x.id));

  it("designers and managers see every org A request", async () => {
    for (const who of ["aDesigner", "aManager", "aAdmin"])
      expect(new Set(await visible(who))).toEqual(new Set([r.aOwn, r.aOther, r.aInternal, r.aClient]));
  });

  it("a requester sees only their own requests", async () => {
    expect(new Set(await visible("aRequester"))).toEqual(new Set([r.aOwn, r.aInternal]));
  });

  it("a client guest sees only requests in their shared project", async () => {
    expect(await visible("aGuest")).toEqual([r.aClient]);
    const projects = await asUser(u.aGuest, async (c) => (await c.query("select id from projects")).rows.map((x) => x.id));
    expect(projects).toEqual([p.a1]);
    const roster = await asUser(u.aGuest, async (c) => (await c.query("select user_id from organisation_memberships")).rows);
    expect(roster).toEqual([{ user_id: u.aGuest }]);
    const groups = await asUser(u.aGuest, async (c) => (await c.query("select id from groups")).rows);
    expect(groups).toEqual([]);
  });

  it("a guest can create a request only inside their project", async () => {
    await rejects(probe(u.aGuest, (c) =>
      c.query("insert into design_requests (org_id, title, requester_id) values ($1,'x',$2)", [o.a, u.aGuest])));
    await rejects(probe(u.aGuest, (c) =>
      c.query("insert into design_requests (org_id, project_id, title, requester_id) values ($1,$2,'x',$3)", [o.a, p.a2, u.aGuest])));
    const n = await probe(u.aGuest, async (c) => (await c.query(
      "insert into design_requests (org_id, project_id, title, requester_id) values ($1,$2,'Client brief',$3)",
      [o.a, p.a1, u.aGuest])).rowCount);
    expect(n).toBe(1);
  });

  it("non-admins cannot change roles; the last admin cannot be demoted", async () => {
    const n = await probe(u.aManager, async (c) =>
      (await c.query("update organisation_memberships set role = 'admin' where user_id = $1", [u.aManager])).rowCount);
    expect(n).toBe(0);
    const msg = await rejects(probe(u.aAdmin, (c) =>
      c.query("update organisation_memberships set role = 'manager' where user_id = $1 and org_id = $2", [u.aAdmin, o.a])));
    expect(msg).toMatch(/at least one active admin/);
  });

  it("nobody can write status, number or org_id directly", async () => {
    for (const col of ["status = 'completed'", "number = 'X-1'", `org_id = '${o.b}'`])
      await rejects(probe(u.aAdmin, (c) => c.query(`update design_requests set ${col} where id = $1`, [r.aOwn])));
    await rejects(probe(u.aAdmin, (c) =>
      c.query("insert into activity_logs (org_id, entity_type, entity_id, action) values ($1,'x',$1,'x')", [o.a])));
    await rejects(probe(u.aAdmin, (c) => c.query("delete from activity_logs")));
  });
});

describe("request lifecycle", () => {
  const go = (who: string, to: string, reason?: string) =>
    asUser(u[who], async (c) => (await c.query("select * from transition_request($1,$2,$3)", [r.aOwn, to, reason ?? null])).rows[0]);

  it("follows the allowed path, numbers on submit, and records history and activity", async () => {
    await rejects(go("aDesigner", "submitted"));                         // only the owner submits
    const sub = await go("aRequester", "submitted");
    expect(sub.number).toBe("ACM-0001");
    await rejects(go("aRequester", "accepted"));                         // requesters cannot accept
    expect((await rejects(go("aManager", "needs_clarification")))).toMatch(/reason/);
    await go("aManager", "needs_clarification", "Which sizes?");
    await go("aRequester", "submitted");
    await go("aManager", "accepted");
    await rejects(go("aManager", "completed"));                          // not an allowed jump
    await go("aDesigner", "in_progress");
    await go("aDesigner", "in_review");
    const done = await go("aManager", "completed");
    expect(done.status).toBe("completed");
    expect(done.number).toBe("ACM-0001");                                // number is stable

    const hist = await asUser(u.aRequester, async (c) => (await c.query(
      "select from_status, to_status from request_status_history where request_id = $1 order by id", [r.aOwn])).rows);
    expect(hist.map((h) => `${h.from_status}>${h.to_status}`)).toEqual([
      "draft>submitted", "submitted>needs_clarification", "needs_clarification>submitted",
      "submitted>accepted", "accepted>in_progress", "in_progress>in_review", "in_review>completed"]);
    const acts = await asUser(u.aManager, async (c) => (await c.query(
      "select action from activity_logs where entity_id = $1", [r.aOwn])).rows);
    expect(acts.filter((a) => a.action === "status_changed")).toHaveLength(7);
  });

  it("request numbers are per org", async () => {
    const n = await asUser(u.aRequester2, async (c) =>
      (await c.query("select number from transition_request($1,'submitted')", [r.aOther])).rows[0].number);
    expect(n).toBe("ACM-0002");
    const b = await pool.query("select number from design_requests where id = $1", [r.bReq]);
    expect(b.rows[0].number).toBe("BET-0001");
  });
});

describe("invitations", () => {
  it("only the invited email can accept, once", async () => {
    const token = "tok-" + Math.random().toString(36).slice(2);
    const newbie = await createUser("newbie@a.test", "Newbie");
    const intruder = await createUser("intruder@x.test", "Intruder");
    await asUser(u.aAdmin, (c) => c.query(
      "insert into invitations (org_id, email, role, token_hash) values ($1,'newbie@a.test','designer', encode(sha256(convert_to($2,'UTF8')),'hex'))",
      [o.a, token]));
    expect(await rejects(asUser(intruder, (c) => c.query("select accept_invitation($1)", [token])))).toMatch(/different email/);
    await asUser(newbie, (c) => c.query("select accept_invitation($1)", [token]));
    const role = await pool.query("select role from organisation_memberships where user_id = $1", [newbie]);
    expect(role.rows[0].role).toBe("designer");
    await rejects(asUser(newbie, (c) => c.query("select accept_invitation($1)", [token])));
  });
});
