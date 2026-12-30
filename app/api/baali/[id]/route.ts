// PATCH  → close (set endDate) or reopen (endDate "") a baali
// DELETE → remove a baali. Its sales and expenses are kept, as General.

import { NextRequest, NextResponse } from "next/server";
import { isValidObjectId } from "mongoose";
import { dbConnect } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/session";
import { Baali } from "@/models/Baali";
import { Income } from "@/models/Income";
import { Expense } from "@/models/Expense";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const { endDate } = await req.json().catch(() => ({}));
  if (!isValidObjectId(id) || typeof endDate !== "string" || !/^(\d{4}-\d{2}-\d{2})?$/.test(endDate)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  await dbConnect();
  const baali = await Baali.findOne({ _id: id, userId: user.userId });
  if (!baali) return NextResponse.json({ error: "Baali not found." }, { status: 404 });
  if (endDate && endDate < baali.startDate) {
    return NextResponse.json({ error: "End date is before the planting date." }, { status: 400 });
  }
  baali.endDate = endDate;
  await baali.save();
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!isValidObjectId(id)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  await dbConnect();
  const deleted = await Baali.findOneAndDelete({ _id: id, userId: user.userId });
  if (!deleted) return NextResponse.json({ error: "Baali not found." }, { status: 404 });

  const mine = { userId: user.userId, baaliId: id };
  await Promise.all([Income.updateMany(mine, { baaliId: "" }), Expense.updateMany(mine, { baaliId: "" })]);
  return NextResponse.json({ ok: true });
}
