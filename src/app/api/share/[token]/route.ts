import { NextResponse } from "next/server";
import { guardApiRequest } from "@/lib/server/api-guard";
import { fetchSharedTripServer } from "@/lib/storage/trip-repository";
import { isSupabaseConfigured } from "@/lib/storage/supabase-client";
import { apiErrorResponse } from "@/lib/utils/errors";
import { sanitizeSharedTrip } from "@/lib/storage/share-sanitize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    // Il link deve aprirsi da chiunque lo riceva: niente blocco same-origin,
    // solo freno anti-abuso.
    const blocked = guardApiRequest(request, {
      name: "share-read",
      limit: 60,
      sameOriginOnly: false,
    });
    if (blocked) return blocked;
    const { token } = await context.params;
    if (!token || token.length < 16 || token.length > 128) {
      return NextResponse.json(
        { error: "Token non valido.", code: "VALIDATION" },
        { status: 400 },
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json({
        mode: "local_only",
        trip: null,
        message:
          "Supabase non configurato: i link cloud non sono disponibili. Usa la condivisione locale sul dispositivo che ha salvato il viaggio.",
      });
    }

    const trip = await fetchSharedTripServer(token);
    if (!trip) {
      return NextResponse.json(
        {
          error: "Link inesistente, scaduto o revocato.",
          code: "NOT_FOUND",
        },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        mode: "live",
        // Note personali e costi non escono mai col link.
        trip: sanitizeSharedTrip(trip),
        permission: "read",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const body = apiErrorResponse(error);
    return NextResponse.json(body, { status: body.status });
  }
}
