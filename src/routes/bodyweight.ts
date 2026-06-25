import { Router, Response } from "express";
import prisma from "../config/db.js";
import { authenticate } from "../middleware/authenticate.js";
import { AuthRequest, CreateBodyWeightBody } from "../types/index.js";

const router = Router();

router.use(authenticate);

// ─── GET /bodyweight ──────────────────────────────────────────────────────────
// Returns all body weight entries for the authenticated user, newest first.
// Optional: ?limit=90&offset=0

router.get("/", async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { limit = "90", offset = "0" } = req.query as {
    limit?: string;
    offset?: string;
  };

  try {
    const entries = await prisma.bodyWeight.findMany({
      where: { userId },
      orderBy: { logDate: "desc" },
      take: Math.min(parseInt(limit), 365),
      skip: parseInt(offset),
    });

    res.json({ entries });
  } catch (err) {
    console.error("Get bodyweight error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /bodyweight ─────────────────────────────────────────────────────────
// Upserts on (userId, logDate) — one entry per day.

router.post("/", async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const body = req.body as CreateBodyWeightBody;

  if (!body.logDate || body.weight === undefined) {
    res.status(400).json({ error: "logDate and weight are required" });
    return;
  }

  if (body.weight <= 0 || body.weight > 500) {
    res.status(400).json({ error: "weight must be between 0 and 500" });
    return;
  }

  const validUnits = ["kg", "lb"];
  if (body.unit && !validUnits.includes(body.unit)) {
    res.status(400).json({ error: "unit must be kg or lb" });
    return;
  }

  try {
    const entry = await prisma.bodyWeight.upsert({
      where: {
        userId_logDate: { userId, logDate: body.logDate },
      },
      update: {
        weight: body.weight,
        unit: body.unit ?? "kg",
      },
      create: {
        userId,
        logDate: body.logDate,
        weight: body.weight,
        unit: body.unit ?? "kg",
      },
    });

    res.status(201).json({ entry });
  } catch (err) {
    console.error("Create bodyweight error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── DELETE /bodyweight/:logDate ──────────────────────────────────────────────

router.delete("/:logDate", async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { logDate } = req.params;

  try {
    const existing = await prisma.bodyWeight.findFirst({
      where: { userId, logDate: String(logDate) },
    });

    if (!existing) {
      res.status(404).json({ error: "Entry not found" });
      return;
    }

    await prisma.bodyWeight.delete({ where: { id: existing.id } });
    res.json({ message: "Entry deleted" });
  } catch (err) {
    console.error("Delete bodyweight error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
