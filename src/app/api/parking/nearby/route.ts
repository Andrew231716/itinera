import { NextResponse } from "next/server";
import { guardApiRequest } from "@/lib/server/api-guard";
import { searchNearbyParking } from "@/lib/parking/search";
import { apiErrorResponse, AppError } from "@/lib/utils/errors";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const blocked = guardApiRequest(request, { name: "parking-nearby", limit: 15 });
    if (blocked) return blocked;
    const { searchParams } = new URL(request.url);
    const lat = Number(searchParams.get("lat"));
    const lng = Number(searchParams.get("lng"));
    const radiusRaw = searchParams.get("radius")
      ? Number(searchParams.get("radius"))
      : undefined;
    const radius =
      radiusRaw != null && Number.isFinite(radiusRaw) ? radiusRaw : undefined;
    const query = searchParams.get("q")?.trim().slice(0, 200) || undefined;
    const label = searchParams.get("label")?.trim().slice(0, 200) || undefined;

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new AppError(
        "VALIDATION",
        "Coordinate lat/lng obbligatorie.",
        400,
      );
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new AppError("VALIDATION", "Coordinate fuori intervallo.", 400);
    }

    const result = await searchNearbyParking({
      center: { lat, lng },
      radiusMeters: radius,
      query,
      label,
    });

    return NextResponse.json(result);
  } catch (error) {
    const body = apiErrorResponse(error);
    return NextResponse.json(body, { status: body.status });
  }
}
