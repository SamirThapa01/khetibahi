// ─────────────────────────────────────────────
//  /api/income/[id]
//  PUT    → update one income record (must belong to the logged-in user)
//  DELETE → delete one income record (must belong to the logged-in user)
// ─────────────────────────────────────────────

import { NextRequest, NextResponse } from "next/server";
import { dbConnect } from "@/lib/mongodb";
import { Income } from "@/models/Income";
import { getCurrentUser } from "@/lib/session";
import { checkBaaliId } from "@/lib/baali";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { id } = await params;
    const body = await req.json();
    const { date, crop, buyer, quantityKg, ratePerKg, amountPaid, note, billImage, season } = body;
    const { baaliId } = body;

    await dbConnect();

    // Only change the baali when one was sent, so other edits keep it
    const checked = baaliId === undefined ? undefined : await checkBaaliId(user.userId, baaliId, crop);
    if (checked === null) {
      return NextResponse.json({ error: "That baali is not for this crop." }, { status: 400 });
    }
    const baali = checked === undefined ? {} : { baaliId: checked };

    const updated = await Income.findOneAndUpdate(
      { _id: id, userId: user.userId },
      { ...baali, date, crop, buyer, quantityKg, ratePerKg, amountPaid, note, billImage: billImage ?? "" , season: season || undefined },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return NextResponse.json({ error: "Income record not found." }, { status: 404 });
    }

    return NextResponse.json({
      id: updated._id.toString(),
      date: updated.date,
      crop: updated.crop,
      buyer: updated.buyer,
      quantityKg: updated.quantityKg,
      ratePerKg: updated.ratePerKg,
      amountPaid: updated.amountPaid,
      note: updated.note,
      billImage: updated.billImage || undefined,
      season: updated.season || undefined,
      baaliId: updated.baaliId || "",
      createdAt: updated.createdAt.toISOString(),
    });
  } catch (err) {
    console.error("update income error:", err);
    return NextResponse.json({ error: "Could not update income record." }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { id } = await params;
    await dbConnect();

    const deleted = await Income.findOneAndDelete({ _id: id, userId: user.userId });
    if (!deleted) {
      return NextResponse.json({ error: "Income record not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("delete income error:", err);
    return NextResponse.json({ error: "Could not delete income record." }, { status: 500 });
  }
}
