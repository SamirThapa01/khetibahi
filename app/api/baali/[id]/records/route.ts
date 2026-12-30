// Adding earlier records to a baali.
// GET  → sales and expenses of this crop, not in any baali, dated within it
// POST → put the ticked ones into the baali

import { NextRequest, NextResponse } from "next/server";
import { isValidObjectId } from "mongoose";
import { dbConnect } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/session";
import { Baali } from "@/models/Baali";
import { Income } from "@/models/Income";
import { Expense } from "@/models/Expense";

type Ctx = { params: Promise<{ id: string }> };

async function find(id: string) {
  const user = await getCurrentUser();
  if (!user || !isValidObjectId(id)) return null;
  await dbConnect();
  const baali = await Baali.findOne({ _id: id, userId: user.userId });
  if (!baali) return null;
  const where = {
    userId: user.userId,
    crop: baali.crop,
    baaliId: { $in: ["", null] },
    date: { $gte: baali.startDate, ...(baali.endDate && { $lte: baali.endDate }) },
  };
  return { where };
}

export async function GET(_req: NextRequest, { params }: Ctx) {
  const found = await find((await params).id);
  if (!found) return NextResponse.json({ error: "Baali not found." }, { status: 404 });

  const [sales, costs] = await Promise.all([
    Income.find(found.where).select("date buyer quantityKg ratePerKg").sort({ date: 1 }),
    Expense.find(found.where).select("date category amount").sort({ date: 1 }),
  ]);
  return NextResponse.json([
    ...sales.map((s) => ({ id: s._id.toString(), type: "Sale", date: s.date, label: s.buyer, amount: s.quantityKg * s.ratePerKg })),
    ...costs.map((e) => ({ id: e._id.toString(), type: "Expense", date: e.date, label: e.category, amount: e.amount })),
  ]);
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const found = await find(id);
  if (!found) return NextResponse.json({ error: "Baali not found." }, { status: 404 });

  const { ids } = await req.json().catch(() => ({}));
  if (!Array.isArray(ids) || !ids.every((x) => typeof x === "string" && isValidObjectId(x))) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const where = { ...found.where, _id: { $in: ids } };
  await Promise.all([Income.updateMany(where, { baaliId: id }), Expense.updateMany(where, { baaliId: id })]);
  return NextResponse.json({ ok: true });
}
