import { Request } from "express";

// ─── Auth ────────────────────────────────────────────────────────────────────

export interface JwtPayload {
  userId: string;
  email: string;
}

export interface AuthRequest extends Request {
  user?: JwtPayload;
}

// ─── Workout Sessions ─────────────────────────────────────────────────────────

export interface SessionEntry {
  exerciseId: string;
  sets: SetLog[];
}

export interface SetLog {
  weight: number;
  reps: number;
  unit: "kg" | "lb";
  completedAt?: string;
}

export type DayId = "push" | "pull" | "legs";

export interface CreateSessionBody {
  dayId: DayId;
  logDate: string; // "YYYY-MM-DD"
  performedAt?: string;
  entries: SessionEntry[];
  notes?: string;
  rpe?: number;
}

export interface UpdateSessionBody extends Partial<CreateSessionBody> {}

// ─── Body Weight ──────────────────────────────────────────────────────────────

export type WeightUnit = "kg" | "lb";

export interface CreateBodyWeightBody {
  logDate: string; // "YYYY-MM-DD"
  weight: number;
  unit: WeightUnit;
}

// ─── Workout Parse ───────────────────────────────────────────────────────────

export interface ParseWorkoutBody {
  message: string;
  dayId?: DayId;
}
