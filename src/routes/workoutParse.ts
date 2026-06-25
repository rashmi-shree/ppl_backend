import { Router, Response } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { AuthRequest, ParseWorkoutBody } from "../types/index.js";

const router = Router();

router.use(authenticate);

// ─── Workout program data (PPL static) ───────────────────────────────────────

interface Exercise {
  id: string;
  name: string;
  aliases?: string[];
}

const EXERCISES: Exercise[] = [
  // Push
  { id: "bench_press", name: "Bench Press", aliases: ["bench", "flat bench"] },
  { id: "incline_bench", name: "Incline Bench Press", aliases: ["incline bench", "incline"] },
  { id: "ohp", name: "Overhead Press", aliases: ["ohp", "shoulder press", "military press"] },
  { id: "dips", name: "Dips", aliases: ["chest dips"] },
  { id: "tricep_pushdown", name: "Tricep Pushdown", aliases: ["pushdown", "rope pushdown"] },
  { id: "lateral_raise", name: "Lateral Raise", aliases: ["laterals", "side raise"] },
  // Pull
  { id: "deadlift", name: "Deadlift", aliases: ["deads", "dl"] },
  { id: "pullup", name: "Pull-up", aliases: ["pullup", "pullups", "pull up", "pull ups", "chinup", "chin up"] },
  { id: "lat_pulldown", name: "Lat Pulldown", aliases: ["pulldown", "lat pull"] },
  { id: "cable_row", name: "Cable Row", aliases: ["seated row", "rows"] },
  { id: "face_pull", name: "Face Pull", aliases: ["face pulls"] },
  { id: "bicep_curl", name: "Bicep Curl", aliases: ["curls", "curl", "barbell curl", "dumbbell curl"] },
  { id: "hammer_curl", name: "Hammer Curl", aliases: ["hammers"] },
  // Legs
  { id: "squat", name: "Squat", aliases: ["squats", "back squat"] },
  { id: "leg_press", name: "Leg Press", aliases: ["leg press"] },
  { id: "leg_curl", name: "Leg Curl", aliases: ["hamstring curl", "lying curl"] },
  { id: "leg_extension", name: "Leg Extension", aliases: ["extensions", "quad extension"] },
  { id: "calf_raise", name: "Calf Raise", aliases: ["calves", "calf raises"] },
  { id: "romanian_deadlift", name: "Romanian Deadlift", aliases: ["rdl", "stiff leg deadlift"] },
];

// ─── Minimal regex parser (ported from lib/chatParse.ts) ─────────────────────

type Unit = "kg" | "lb";

interface ParsedSet {
  setNo: number;
  weight: number | null;
  reps: number | null;
}

interface ParseResult {
  exercise: Exercise | null;
  candidates: Exercise[];
  unit: Unit;
  sets: ParsedSet[];
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/×/g, "x")
    .replace(/[^a-z0-9\s.,;/+-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stem(t: string): string {
  return t.endsWith("s") && t.length > 3 ? t.slice(0, -1) : t;
}

function scoreExercise(msg: string, ex: Exercise): { score: number; plen: number } {
  const phrases = [ex.name, ...(ex.aliases ?? [])].map(normalize).filter(Boolean);
  const msgStems = new Set(
    msg.replace(/[.,;/]/g, " ").split(" ").map(stem).filter(Boolean)
  );
  let score = 0;
  let plen = 0;
  for (const p of phrases) {
    if (!p) continue;
    const words = p.split(" ").filter(Boolean);
    if (msg.includes(p)) {
      score = Math.max(score, 0.75 + Math.min(0.2, (words.length - 1) * 0.07));
      plen = Math.max(plen, words.length);
    }
    const ptoks = words.map(stem);
    if (ptoks.length) {
      const hit = ptoks.filter((t) => msgStems.has(t)).length;
      score = Math.max(score, (hit / ptoks.length) * 0.6);
    }
  }
  return { score, plen };
}

function detectUnit(text: string, fallback: Unit): Unit {
  if (/\b(lbs?|pounds?)\b/.test(text)) return "lb";
  if (/\b(kgs?|kilos?|kilograms?)\b/.test(text)) return "kg";
  return fallback;
}

function parseClause(clause: string): { weight: number | null; reps: number | null } {
  let weight: number | null = null;
  let reps: number | null = null;
  let work = ` ${clause} `;

  const xm = work.match(/(\d+(?:\.\d+)?)\s*(?:kgs?|kilos?|lbs?|pounds?)?\s*[x*]\s*(\d+)/);
  if (xm) return { weight: Number(xm[1]), reps: Number(xm[2]) };

  const wm = work.match(/(\d+(?:\.\d+)?)\s*(?:kgs?|kilograms?|kilos?|lbs?|pounds?)\b/);
  if (wm) { weight = Number(wm[1]); work = work.replace(wm[0], "  "); }

  const rm = work.match(/(\d+)\s*(?:reps?|rps?)\b/) || work.match(/\breps?\s*(\d+)/);
  if (rm) { reps = Number(rm[1]); work = work.replace(rm[0], "  "); }

  const bare = (work.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  if (weight === null && reps === null) {
    if (bare.length >= 2) { weight = bare[0]; reps = bare[1]; }
    else if (bare.length === 1) { weight = bare[0]; }
  } else if (weight === null && bare.length) { weight = bare[0]; }
  else if (reps === null && bare.length) { reps = bare[0]; }

  return { weight, reps };
}

function parseSets(text: string): ParsedSet[] {
  const chunks = text
    .split(/,|;|\band\b/)
    .map((c) => c.trim())
    .filter((c) => /\d/.test(c));
  const sets: ParsedSet[] = [];
  chunks.forEach((c) => {
    const { weight, reps } = parseClause(c);
    if (weight === null && reps === null) return;
    sets.push({ setNo: sets.length + 1, weight, reps });
  });
  return sets;
}

function parseWorkoutMessage(raw: string, defaultUnit: Unit = "kg"): ParseResult {
  const msg = normalize(raw);
  const unit = detectUnit(msg, defaultUnit);

  const scored = EXERCISES.map((ex) => ({ ex, ...scoreExercise(msg, ex) }))
    .sort((a, b) => b.score - a.score);

  let exercise: Exercise | null = null;
  let candidates: Exercise[] = [];

  const maxPlen = scored.reduce((mx, s) => Math.max(mx, s.plen), 0);
  if (maxPlen >= 1) {
    const withMax = scored.filter((s) => s.plen === maxPlen);
    if (withMax.length === 1) exercise = withMax[0].ex;
    else candidates = withMax.map((s) => s.ex);
  } else {
    const top = scored[0];
    const second = scored[1];
    const tie = second && top.score - second.score < 0.12 && second.score >= 0.35;
    if (top && top.score >= 0.45 && !tie) exercise = top.ex;
    else if (top && top.score >= 0.3)
      candidates = scored.filter((s) => s.score >= Math.max(0.3, top.score - 0.15)).map((s) => s.ex);
  }

  if (!exercise && candidates.length === 1) { exercise = candidates[0]; candidates = []; }

  const sets = parseSets(msg);
  return { exercise, candidates, unit, sets };
}

// ─── POST /parse-workout ──────────────────────────────────────────────────────
// Parses a natural-language workout message.
// Falls back to local regex if HF_TOKEN is not configured.

router.post("/", async (req: AuthRequest, res: Response): Promise<void> => {
  const body = req.body as ParseWorkoutBody;

  if (!body.message || typeof body.message !== "string") {
    res.status(400).json({ error: "message is required" });
    return;
  }

  const hfToken = process.env.HF_TOKEN;

  // ── LLM path ──────────────────────────────────────────────────────────────
  if (hfToken) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);

      const exerciseNames = EXERCISES.map((e) => e.name).join(", ");
      const prompt = `You are a workout logging assistant. Parse this message into JSON.
Exercises available: ${exerciseNames}
Message: "${body.message}"
Respond with JSON only: { "exercise": "<exercise name or null>", "sets": [{ "weight": <number or null>, "reps": <number or null>, "unit": "kg|lb" }] }`;

      const llmRes = await fetch(
        "https://api-inference.huggingface.co/models/Qwen/Qwen2.5-7B-Instruct/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${hfToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "Qwen/Qwen2.5-7B-Instruct",
            messages: [{ role: "user", content: prompt }],
            max_tokens: 200,
            temperature: 0.1,
          }),
          signal: controller.signal,
        }
      );

      clearTimeout(timeout);

      if (llmRes.ok) {
        const data = (await llmRes.json()) as {
          choices: { message: { content: string } }[];
        };
        const content = data.choices?.[0]?.message?.content ?? "";
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as {
            exercise: string | null;
            sets: { weight: number | null; reps: number | null; unit?: string }[];
          };
          res.json({ source: "llm", result: parsed });
          return;
        }
      }
    } catch {
      // LLM failed — fall through to regex
    }
  }

  // ── Regex fallback ────────────────────────────────────────────────────────
  const result = parseWorkoutMessage(body.message);
  res.json({ source: "regex", result });
});

export default router;
