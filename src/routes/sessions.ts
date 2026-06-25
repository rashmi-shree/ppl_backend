import { Router, Response } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../config/db.js";
import { authenticate } from "../middleware/authenticate.js";
import { AuthRequest, CreateSessionBody, UpdateSessionBody } from "../types/index.js";

const router = Router();

// All session routes require authentication
router.use(authenticate);

// ─── GET /sessions ────────────────────────────────────────────────────────────
// Returns all sessions for the authenticated user, ordered newest first.
// Optional query params: ?dayId=push|pull|legs&limit=50&offset=0

router.get("/", async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { dayId, limit = "50", offset = "0" } = req.query as {
    dayId?: string;
    limit?: string;
    offset?: string;
  };
  const dayIdStr = Array.isArray(dayId) ? dayId[0] : dayId;

  try {
    const sessions = await prisma.workoutSession.findMany({
      where: {
        userId,
        ...(dayIdStr ? { dayId: dayIdStr } : {}),
      },
      orderBy: { performedAt: "desc" },
      take: Math.min(parseInt(limit), 200),
      skip: parseInt(offset),
    });

    res.json({ sessions });
  } catch (err) {
    console.error("Get sessions error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /sessions/:id ────────────────────────────────────────────────────────

router.get("/:id", async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { id } = req.params;

  try {
    const session = await prisma.workoutSession.findFirst({
      where: { id: String(id), userId },
    });

    if (!session) {
      res.status(404).json({ error: "Session not found" });
      return;
    }

    res.json({ session });
  } catch (err) {
    console.error("Get session error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /sessions ───────────────────────────────────────────────────────────
// Upserts on (userId, dayId, logDate) — matching existing Supabase behaviour.

router.post("/", async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const body = req.body as CreateSessionBody;

  if (!body.dayId || !body.logDate || !body.entries) {
    res.status(400).json({ error: "dayId, logDate, and entries are required" });
    return;
  }

  const validDayIds = ["push", "pull", "legs"];
  if (!validDayIds.includes(body.dayId)) {
    res.status(400).json({ error: "dayId must be push, pull, or legs" });
    return;
  }

  try {
    const session = await prisma.workoutSession.upsert({
      where: {
        userId_dayId_logDate: {
          userId,
          dayId: body.dayId,
          logDate: body.logDate,
        },
      },
      update: {
        entries: body.entries as unknown as Prisma.InputJsonValue,
        notes: body.notes ?? null,
        rpe: body.rpe ?? null,
        performedAt: body.performedAt ? new Date(body.performedAt) : undefined,
      },
      create: {
        userId,
        dayId: body.dayId,
        logDate: body.logDate,
        performedAt: body.performedAt ? new Date(body.performedAt) : new Date(),
        entries: body.entries as unknown as Prisma.InputJsonValue,
        notes: body.notes ?? null,
        rpe: body.rpe ?? null,
      },
    });

    res.status(201).json({ session });
  } catch (err) {
    console.error("Create session error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── PUT /sessions/:id ────────────────────────────────────────────────────────

router.put("/:id", async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { id } = req.params;
  const body = req.body as UpdateSessionBody;

  try {
    const existing = await prisma.workoutSession.findFirst({
      where: { id: String(id), userId },
    });

    if (!existing) {
      res.status(404).json({ error: "Session not found" });
      return;
    }

    const updateData: Prisma.WorkoutSessionUpdateInput = {};
    if (body.entries !== undefined) updateData.entries = body.entries as unknown as Prisma.InputJsonValue;
    if (body.notes !== undefined) updateData.notes = body.notes;
    if (body.rpe !== undefined) updateData.rpe = body.rpe;
    if (body.performedAt !== undefined) updateData.performedAt = new Date(body.performedAt);

    const updated = await prisma.workoutSession.update({
      where: { id: String(id) },
      data: updateData,
    });

    res.json({ session: updated });
  } catch (err) {
    console.error("Update session error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── DELETE /sessions/:id ─────────────────────────────────────────────────────

router.delete("/:id", async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const { id } = req.params;

  try {
    const existing = await prisma.workoutSession.findFirst({
      where: { id: String(id), userId },
    });

    if (!existing) {
      res.status(404).json({ error: "Session not found" });
      return;
    }

    await prisma.workoutSession.delete({ where: { id: String(id) } });
    res.json({ message: "Session deleted" });
  } catch (err) {
    console.error("Delete session error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
