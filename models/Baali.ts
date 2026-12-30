// One planting of one crop, from planting day to last harvest.
// It can run for any length of time and cross calendar years.

import { Schema, models, model, Types } from "mongoose";

export interface IBaali {
  _id: string;
  userId: Types.ObjectId;
  crop: string;
  name: string;
  startDate: string; // "YYYY-MM-DD"
  endDate: string;   // "" while the crop is still growing
}

const BaaliSchema = new Schema<IBaali>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    crop: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    startDate: { type: String, required: true },
    endDate: { type: String, default: "" },
  },
  { timestamps: true }
);

export const Baali = models.Baali || model<IBaali>("Baali", BaaliSchema);

export default Baali;
