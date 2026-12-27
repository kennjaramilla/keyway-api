import { getConnectionToken } from "@nestjs/mongoose";
import type { Connection } from "mongoose";
import { useApp } from "../../test/app.js";

describe("GET /api/health", () => {
  const api = useApp();

  it("reports the API and database as up, without a session", async () => {
    const res = await api.http().get("/api/health").expect(200);
    expect(res.body).toEqual({ status: "ok", database: "up" });
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("answers unknown routes with problem details", async () => {
    const res = await api.as("resident").get("/api/nope").expect(404);
    expect(res.body).toMatchObject({ status: 404 });
    expect(res.headers["content-type"]).toMatch(/json/);
  });
});

describe("GET /api/health/ready", () => {
  const api = useApp();
  const db = () => api.app.get<Connection>(getConnectionToken()).db!;
  afterEach(() => vi.restoreAllMocks());

  it("is ready when MongoDB answers", async () => {
    const res = await api.http().get("/api/health/ready").expect(200);
    expect(res.body).toEqual({ status: "ready" });
  });

  it("answers 503 when the ping fails, while liveness stays 200", async () => {
    vi.spyOn(db(), "command").mockRejectedValue(new Error("no primary"));
    const res = await api.http().get("/api/health/ready").expect(503);
    expect(res.body).toMatchObject({ title: "Not ready", status: 503 });
    expect(JSON.stringify(res.body)).not.toContain("no primary");
    await api.http().get("/api/health").expect(200);
  });
});

describe("X-Request-Id", () => {
  const api = useApp();
  afterEach(() => vi.restoreAllMocks());

  it("gives every response its own ID, errors included", async () => {
    const ok = await api.http().get("/api/health").expect(200);
    const denied = await api.http().get("/api/requests").expect(401);
    expect(ok.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(denied.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(denied.headers["x-request-id"]).not.toBe(ok.headers["x-request-id"]);
  });

  it("keeps a safe incoming ID and replaces an unsafe one", async () => {
    const send = (id: string) => api.http().get("/api/health").set("X-Request-Id", id);
    expect((await send("edge-12345678")).headers["x-request-id"]).toBe("edge-12345678");
    expect((await send("bad id {level=error}")).headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("puts the ID in a 500 so it can be matched to the log", async () => {
    const { Store } = await import("../database/store.js");
    vi.spyOn(api.app.get(Store), "findById").mockRejectedValue(new Error("secret detail"));
    const res = await api.as("resident").get("/api/session").expect(500);
    expect(res.body).toEqual({
      title: "Server error",
      status: 500,
      requestId: res.headers["x-request-id"],
    });
  });
});
