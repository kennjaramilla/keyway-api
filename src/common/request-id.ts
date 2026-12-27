import { randomUUID } from "node:crypto";
import type { RequestHandler, Response } from "express";

export const REQUEST_ID_HEADER = "X-Request-Id";
const SAFE_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** Reuses a proxy's request ID when it's safe to log, otherwise makes one, and sends it back. */
export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.get(REQUEST_ID_HEADER);
  res.setHeader(REQUEST_ID_HEADER, incoming && SAFE_ID.test(incoming) ? incoming : randomUUID());
  next();
};

export const requestIdOf = (res: Response) => String(res.getHeader(REQUEST_ID_HEADER) ?? "");
