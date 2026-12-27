import { Controller, Get } from "@nestjs/common";
import { Public } from "../auth/session.guard.js";
import { InjectConnection } from "@nestjs/mongoose";
import type { Connection } from "mongoose";
import { Problem } from "../common/problem.js";

const PING_TIMEOUT_MS = 2000;

@Public()
@Controller("health")
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  /** Liveness plus whether MongoDB is connected (readyState 1). */
  @Get()
  check() {
    return { status: "ok", database: this.connection.readyState === 1 ? "up" : "down" };
  }

  /** Readiness: 503 until MongoDB answers a ping, so a load balancer can hold traffic back. */
  @Get("ready")
  async ready() {
    if (!(await this.databaseAnswers())) {
      throw new Problem(503, "Not ready", "The database isn't answering.");
    }
    return { status: "ready" };
  }

  private async databaseAnswers() {
    const { db, readyState } = this.connection;
    if (!db || readyState !== 1) return false;
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), PING_TIMEOUT_MS);
    });
    const ping = db.command({ ping: 1 }).then(
      () => true,
      () => false,
    );
    try {
      return await Promise.race([ping, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
