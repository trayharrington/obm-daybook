import { describe, it, expect } from "vitest";
import { GET, POST } from "./route";

describe("/api/accounts", () => {
  it("R17 non-JSON body is 400", async () => {
    const req = new Request("http://localhost/api/accounts", {
      method: "POST",
      body: "this is not json",
    });

    const res = await POST(req);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Request body must be JSON" });
  });
  it("R1 lists accounts", async () => {
    const res = await GET();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
  });
  it("R5 invalid body is 400", async () => {
    const req = new Request("http://localhost/api/accounts", {
      method: "POST",
      body: JSON.stringify({ accountName: "Test Co" }),
    });

    const res = await POST(req);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "planSize is required" });
  });
  it("R4 create returns 201 with defaults", async () => {
    const req = new Request("http://localhost/api/accounts", {
      method: "POST",
      body: JSON.stringify({
        accountName: "Test Co",
        owner: { name: "Testy McTesterson", email: "testy@test.example.com" },
        planSize: "Medium",
        customerType: "new_business",
        startDate: "2026-11-02",
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(body.id).toBeTypeOf("string");
    expect(body.welcomeSentOn).toBeNull();
    expect(body.authorizedContacts).toEqual([]);
  });
});
