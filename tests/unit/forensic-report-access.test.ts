import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ current: vi.fn(), find: vi.fn() }));
vi.mock("@/lib/auth/current-admin", () => ({ getCurrentAdmin: mocks.current }));
vi.mock("@/lib/database", () => ({
  database: { forensicIncident: { findUnique: mocks.find } }
}));
import { GET } from "../../app/api/admin/operaciones/[incidentId]/informe/route";

describe("private forensic report", () => {
  beforeEach(() => vi.clearAllMocks());
  it("rejects anonymous and editor before reading evidence", async () => {
    mocks.current.mockResolvedValueOnce(null).mockResolvedValueOnce({ role: "EDITOR" });
    const context = { params: Promise.resolve({ incidentId: "example" }) };
    expect((await GET(new Request("https://janvier.example"), context)).status).toBe(401);
    expect((await GET(new Request("https://janvier.example"), context)).status).toBe(403);
    expect(mocks.find).not.toHaveBeenCalled();
  });
});
