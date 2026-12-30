// GET  → the user's baalis, each with its own income and expense totals
// POST → start a new baali

import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { dbConnect } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/session";
import { Baali } from "@/models/Baali";
import { Income } from "@/models/Income";
import { Expense } from "@/models/Expense";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await dbConnect();
  const match = { userId: new Types.ObjectId(user.userId), baaliId: { $nin: ["", null] } };

  const [baalis, sales, costs] = await Promise.all([
    Baali.find({ userId: user.userId }).sort({ startDate: -1, createdAt: -1 }),
    Income.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$baaliId",
          income: { $sum: { $multiply: ["$quantityKg", "$ratePerKg"] } },
          received: { $sum: "$amountPaid" },
          kg: { $sum: "$quantityKg" },
        },
      },
    ]),
    Expense.aggregate([{ $match: match }, { $group: { _id: "$baaliId", expense: { $sum: "$amount" } } }]),
  ]);

  return NextResponse.json(
    baalis.map((b) => {
      const id = b._id.toString();
      const s = sales.find((x) => x._id === id);
      const income = s?.income ?? 0;
      const expense = costs.find((x) => x._id === id)?.expense ?? 0;
      return {
        id,
        crop: b.crop,
        name: b.name,
        startDate: b.startDate,
        endDate: b.endDate,
        income,
        expense,
        profit: income - expense,
        due: Math.max(income - (s?.received ?? 0), 0),
        kg: s?.kg ?? 0,
      };
    })
  );
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { crop, name, startDate } = await req.json().catch(() => ({}));
  if (!crop || crop === "All Crops" || !String(name ?? "").trim() || !/^\d{4}-\d{2}-\d{2}$/.test(startDate ?? "")) {
    return NextResponse.json({ error: "Crop, name and planting date are required." }, { status: 400 });
  }

  await dbConnect();
  const created = await Baali.create({ userId: user.userId, crop, name: String(name).trim().slice(0, 60), startDate });
  return NextResponse.json({ id: created._id.toString() }, { status: 201 });
}
