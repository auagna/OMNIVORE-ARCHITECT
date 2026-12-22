import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { SupabaseOARepository } from "@/lib/supabase-repository";
import type {
  Database,
  GatheringDetailRow,
  GatheringPaymentInstructionRow,
  ParticipationRow,
  ProgramRow,
  SafeMemberRow,
} from "@/types/database";

const now = "2026-08-01T00:00:00.000Z";
const until = "2026-09-01T00:00:00.000Z";
const memberId = "00000000-0000-4000-8000-000000000002";
const programId = "00000000-0000-4000-8000-000000000003";
const host: SafeMemberRow = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "김OA",
  image_media_id: null,
  occupation: null,
  bio: null,
  interests: [],
};
const program: ProgramRow = {
  id: programId,
  code: "G028",
  type: "GATHERING",
  title: "목재 오브젝트 만들기",
  description: "목재로 작은 오브젝트를 만듭니다.",
  host_id: host.id,
  start_at: "2026-08-22T05:00:00.000Z",
  end_at: null,
  location: "OA ROOM",
  map_url: null,
  capacity: 6,
  status: "OPEN",
  cover_image_id: null,
  created_at: now,
  updated_at: now,
};
const detail: GatheringDetailRow = {
  program_id: programId,
  detail_type: "GATHERING",
  category: "WORKSHOP",
  meeting_point: null,
  recruitment_deadline: null,
  waitlist_enabled: true,
  cost_type: "HOST_COLLECT",
  estimated_price: null,
  purchase_url: null,
  purchase_note: null,
  participation_fee: 25000,
  fee_includes: null,
  payment_deadline: null,
  cancellation_policy: null,
  bring_items: null,
  notice: null,
};
const instruction: GatheringPaymentInstructionRow = {
  program_id: programId,
  payment_info: "참가자 전용 납부 안내",
  updated_at: now,
};
const participation: ParticipationRow = {
  id: "00000000-0000-4000-8000-000000000004",
  program_id: programId,
  user_id: memberId,
  status: "CONFIRMED",
  payment_status: "PENDING",
  joined_at: now,
  updated_at: now,
};

function fixture(session: "guest" | "member" | "participant") {
  const signedIn = session !== "guest";
  const missing = { name: "AuthSessionMissingError", message: "Auth session missing!" };
  const auth = {
    getClaims: vi.fn().mockResolvedValue(signedIn
      ? { data: { claims: { sub: memberId } }, error: null }
      : { data: null, error: missing }),
    getUser: vi.fn().mockResolvedValue(signedIn
      ? { data: { user: { id: memberId } }, error: null }
      : { data: { user: null }, error: missing }),
  };
  const rows: Record<string, unknown[]> = {
    programs: [program],
    gathering_details: [detail],
    talk_details: [],
    reading_details: [],
    records: [],
    gathering_payment_instructions: session === "participant" ? [instruction] : [],
    participations: session === "participant" ? [participation] : [],
  };
  const from = vi.fn((table: string) => {
    if (!(table in rows)) throw new Error(`Unexpected table: ${table}`);
    return Object.assign(Promise.resolve({ data: rows[table], error: null }), {
      select() { return this; },
      in() { return this; },
      order() { return this; },
    });
  });
  const rpc = vi.fn(async (name: string, args: { p_program_id: string }) => {
    expect(args.p_program_id).toBe(programId);
    if (name === "get_program_host_profile") return { data: [host], error: null };
    if (name === "get_program_participant_counts") {
      return { data: [{ confirmed_count: 4, waitlist_count: 2 }], error: null };
    }
    throw new Error(`Unexpected RPC: ${name}`);
  });
  const client = { auth, from, rpc } as unknown as SupabaseClient<Database>;
  return { repository: new SupabaseOARepository(client), from };
}

const publicProgram = {
  id: programId,
  detail: { cost: { type: "HOST_COLLECT", participationFee: 25000, paymentInfo: null } },
};
const publicSnapshot = {
  program: publicProgram,
  host: { id: host.id, name: host.name },
  participantCounts: { confirmed: 4, waitlist: 2 },
};

describe("Supabase public Program reads", () => {
  it("preserves host and aggregate counts on Home, Explore and ALL without private queries", async () => {
    const { repository, from } = fixture("guest");
    await expect(repository.getHomeData(now)).resolves.toMatchObject({
      myNext: null,
      next: publicSnapshot,
      open: [publicSnapshot],
    });
    await expect(repository.listPrograms({}, now)).resolves.toMatchObject([publicSnapshot]);
    await expect(repository.listCalendarPrograms(now, until, now, "ALL")).resolves.toMatchObject([publicSnapshot]);
    expect(from).not.toHaveBeenCalledWith("participations");
    expect(from).not.toHaveBeenCalledWith("gathering_payment_instructions");
  });

  it.each([null, memberId])("never trusts a guest-supplied viewer id (%s) on detail reads", async (viewerId) => {
    const { repository, from } = fixture("guest");
    await expect(repository.getProgramById(programId, viewerId)).resolves.toMatchObject(publicProgram);
    await expect(repository.getProgramSnapshotById(programId, now, viewerId)).resolves.toMatchObject(publicSnapshot);
    expect(from).not.toHaveBeenCalledWith("participations");
    expect(from).not.toHaveBeenCalledWith("gathering_payment_instructions");
  });

  it("personalizes Home only for the verified user and never loads payment instructions for it", async () => {
    const { repository, from } = fixture("participant");
    await expect(repository.getHomeData(now, host.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(repository.getHomeData(now, memberId)).resolves.toMatchObject({
      myNext: publicSnapshot, next: null, open: [],
    });
    expect(from).not.toHaveBeenCalledWith("gathering_payment_instructions");
    const guest = fixture("guest");
    await expect(guest.repository.getHomeData(now, memberId)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(guest.from).not.toHaveBeenCalledWith("participations");
  });

  it("uses the signed-in participant's own row for MINE and allowed instructions for detail", async () => {
    const { repository, from } = fixture("participant");
    await expect(repository.listCalendarPrograms(now, until, now, "MINE", memberId)).resolves.toMatchObject([
      { program: { id: programId }, participantCounts: publicSnapshot.participantCounts },
    ]);
    expect(from).toHaveBeenCalledWith("participations");
    const allowed = { id: programId, detail: { cost: { paymentInfo: instruction.payment_info } } };
    await expect(repository.getProgramSnapshotById(programId, now, memberId)).resolves.toMatchObject({
      ...publicSnapshot,
      program: allowed,
    });
    await expect(repository.getProgramById(programId, memberId)).resolves.toMatchObject(allowed);
  });

  it("keeps an unrelated signed-in member's MINE empty and respects withheld instructions", async () => {
    const { repository } = fixture("member");
    await expect(repository.listCalendarPrograms(now, until, now, "MINE", memberId)).resolves.toEqual([]);
    await expect(repository.getProgramSnapshotById(programId, now, memberId)).resolves.toMatchObject(publicSnapshot);
  });
});
