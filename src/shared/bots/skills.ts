/** How good a bot is. Bots press the same buttons as people and have the same kart, health and weapons. Only this differs. */
export const BOT_LEVELS = ['easy', 'medium', 'hard'] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];
export const isBotLevel = (v: unknown): v is BotLevel => (BOT_LEVELS as readonly unknown[]).includes(v);

export interface Skill {
  /** Seconds before a bot notices what someone else has done. */
  react: number;
  /** Typical aiming mistake, in radians. */
  aim: number;
  /** Largest error it accepts before pulling the trigger. */
  trigger: number;
  /** Seconds between decisions. */
  think: number;
  /** Seconds it remembers a rival it can no longer see. */
  memory: number;
  /** Fuel it keeps in reserve. Above a full tank it never boosts. */
  reserve: number;
  /** Chance of noticing a shot, a grenade or a mine in time to do something about it. */
  alert: number;
  /** Fastest it likes to drive, as a share of top speed. */
  pace: number;
}

export const SKILLS: Record<BotLevel, Skill> = {
  easy: { react: 0.6, aim: 0.3, trigger: 0.22, think: 0.3, memory: 1, reserve: 200, alert: 0.12, pace: 0.72 },
  medium: { react: 0.3, aim: 0.08, trigger: 0.07, think: 0.13, memory: 3, reserve: 55, alert: 0.5, pace: 0.93 },
  hard: { react: 0.13, aim: 0.018, trigger: 0.035, think: 0.07, memory: 5, reserve: 15, alert: 0.9, pace: 1 },
};
