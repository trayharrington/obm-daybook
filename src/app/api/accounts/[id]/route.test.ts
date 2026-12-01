import { describe, it, expect } from "vitest";
import { GET } from "./route";

const req = new Request("http://localhost/api/accounts/x");
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

describe("/api/accounts/[id]", () => {
  it("R2 returns one account", async () => {
    const res = await GET(req, ctx("a1b2c3"));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.accountName).toEqual("Prairie Oak Bakery");
  });

  it("R3 unknown id is 404", async () => {
    const res = await GET(req, ctx("aabbcc"));

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Account aabbcc not found" });
  });
});
