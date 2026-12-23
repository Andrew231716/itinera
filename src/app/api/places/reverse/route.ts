import { NextResponse } from "next/server";
import { guardApiRequest } from "@/lib/server/api-guard";
import { getServerGoogleMapsKey } from "@/lib/config/env";
import { reverseGeocode } from "@/lib/google/places-client";
import { apiErrorResponse, AppError } from "@/lib/utils/errors";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const blocked = guardApiRequest(request, { name: "places-reverse", limit: 20 });
    if (blocked) return blocked;
    const { searchParams } = new URL(request.url);
    const lat = Number(searchParams.get("lat"));
    const lng = Number(searchParams.get("lng"));

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new AppError(
        "VALIDATION",
        "Parametri lat e lng obbligatori.",
        400,
      );
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new AppError("VALIDATION", "Coordinate fuori intervallo.", 400);
    }

    const result = await reverseGeocode(lat, lng, getServerGoogleMapsKey());
    return NextResponse.json(result);
  } catch (error) {
    const body = apiErrorResponse(error);
    return NextResponse.json(body, { status: body.status });
  }
}
