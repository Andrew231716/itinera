import { NextResponse } from "next/server";
import { guardApiRequest } from "@/lib/server/api-guard";
import { getPublicConfigPayload } from "@/lib/config/readiness";
import { apiErrorResponse } from "@/lib/utils/errors";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const blocked = guardApiRequest(request, {
      name: "maps-config",
      limit: 60,
    });
    if (blocked) return blocked;
    return NextResponse.json(getPublicConfigPayload());
  } catch (error) {
    const body = apiErrorResponse(error);
    return NextResponse.json(body, { status: body.status });
  }
}
