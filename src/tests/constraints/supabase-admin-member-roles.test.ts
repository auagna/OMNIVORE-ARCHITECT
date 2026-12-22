import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20261222120000_admin_member_roles.sql"),
  "utf8",
)
  .replace(/--[^\n]*/g, "")
  .replace(/\s+/g, " ");

describe("Admin member role RPC", () => {
  it("restricts execution and never grants browser writes to users.status", () => {
    expect(sql).toContain(
      "function public.set_member_role(p_user_id uuid, p_role public.user_status) returns void",
    );
    expect(sql).toContain("security definer set search_path = ''");
    expect(sql).toContain(
      "revoke all on function public.set_member_role(uuid, public.user_status) from public, anon, authenticated;",
    );
    expect(sql.match(/grant [^;]+;/gi)).toEqual([
      "grant execute on function public.set_member_role(uuid, public.user_status) to authenticated;",
    ]);
  });

  it("locks both accounts in order and rechecks the distinct acting operator", () => {
    expect(sql).toContain("actor_id uuid := auth.uid()");
    expect(sql).toMatch(/if actor_id is null then raise exception .*?'UNAUTHORIZED'/);
    expect(sql).toMatch(/if not private\.oa_is_admin\(\) then raise exception .*?'FORBIDDEN'/);
    expect(sql).toMatch(/if actor_id = p_user_id then raise exception .*?'SELF_ROLE_CHANGE'/);
    const lock = "from public.users where id in (actor_id, p_user_id) order by id for update;";
    expect(sql.indexOf(lock)).toBeGreaterThan(sql.indexOf("SELF_ROLE_CHANGE"));
    expect(sql.slice(sql.indexOf(lock))).toMatch(
      /if not exists \(select 1 from public\.users where id = actor_id and status = 'ADMIN'\) then raise exception .*?'FORBIDDEN'.*?update public\.users/,
    );
  });

  it("rejects unknown, pending or stale targets and changes only the requested role", () => {
    expect(sql).toMatch(/from public\.users where id = p_user_id; if not found then raise exception .*?'MEMBER_NOT_FOUND'/);
    expect(sql).toContain(
      "if p_role is null or not ( (current_status = 'MEMBER' and p_role = 'ADMIN') or (current_status = 'ADMIN' and p_role = 'MEMBER') ) then raise exception",
    );
    expect(sql).toContain("message = 'INVALID_TRANSITION'");
    expect(sql.match(/update public\.users [^;]+;/gi)).toEqual([
      "update public.users set status = p_role, updated_at = clock_timestamp() where id = p_user_id;",
    ]);
  });

  it("requires membership and a verified, active, matching identity for promotion only", () => {
    const promotion = sql.split("if p_role = 'ADMIN' then ")[1]?.split("end if; end if;")[0];
    expect(promotion).toContain("from public.memberships where user_id = p_user_id for key share;");
    expect(promotion).toContain("message = 'MEMBERSHIP_REQUIRED'");
    expect(promotion).toContain("from auth.users where id = p_user_id and lower(email) = lower(member_email)");
    expect(promotion).toContain("email_confirmed_at is not null and deleted_at is null");
    expect(promotion).toContain("(banned_until is null or banned_until <= now()) for share;");
    expect(promotion).toContain("message = 'VERIFIED_MEMBER_REQUIRED'");
  });
});
