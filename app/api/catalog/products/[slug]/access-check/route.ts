import { NextResponse } from "next/server";
import {
  assertRequestRate,
  assertSameOriginMutation
} from "@/lib/security/request-guard";

// Compatibility for older clients. Sign-in remains a voluntary action.
export async function POST(request: Request) {
  const originError = assertSameOriginMutation(request);
  if (originError) return originError;

  const rateError = await assertRequestRate(
    request,
    "public",
    "catalog-account-check",
    60
  );
  if (rateError) return rateError;

  return NextResponse.json(
    { status: "GUEST" },
    { headers: { "Cache-Control": "no-store" } }
  );
}
