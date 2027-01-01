import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  checkLoginRateLimit,
  createSessionCookie,
  recordFailedLoginAttempt,
  resetLoginRateLimit,
  verifyPassword,
} from "@/lib/auth";

const loginSchema = z.object({
  password: z.string().min(1, "Password is required").max(256),
});

function getClientKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const firstIp = forwarded?.split(",")[0]?.trim();
  return firstIp || request.headers.get("x-real-ip") || "unknown";
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const key = getClientKey(request);
  const rate = checkLoginRateLimit(key);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many login attempts. Try again in ${rate.retryAfterSeconds}s.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid password" },
      { status: 400 },
    );
  }

  if (!process.env.APP_PASSWORD_HASH || !process.env.SESSION_SECRET) {
    return NextResponse.json(
      { error: "Server auth is not configured." },
      { status: 500 },
    );
  }

  if (!verifyPassword(parsed.data.password)) {
    recordFailedLoginAttempt(key);
    return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
  }

  resetLoginRateLimit(key);
  await createSessionCookie();
  return NextResponse.json({ ok: true });
}
