import type { StrikeOrder, SwapOrder, World } from '../combat/types';
import type { ArenaMap } from '../map';
import { packInput } from '../net/rules';
import { Bot, type Huddle } from './bot';
import { navOf } from './nav';
import { SKILLS, type BotLevel } from './skills';

/** The bots of one match. */
export class Squad {
  private bots = new Map<number, Bot>();
  private huddle: Huddle = { hunting: new Map(), searchedAt: -1 };

  private order: { fighter: number; strike?: StrikeOrder; swap?: SwapOrder } | undefined;

  constructor(private map: ArenaMap, private random: () => number = Math.random) {}

  add(fighter: number, level: BotLevel) {
    this.bots.set(fighter, new Bot(fighter, navOf(this.map), SKILLS[level], this.huddle, this.random));
  }

  remove(fighter: number) {
    this.bots.delete(fighter);
    this.huddle.hunting.delete(fighter);
  }

  /** The buttons a bot presses for the next tick, packed like a player's. Call once per tick for each. */
  bits(fighter: number, world: World): number {
    const bot = this.bots.get(fighter);
    if (!bot) return 0;
    const input = bot.step(world);
    this.order = { fighter, strike: input.strike, swap: input.swap };
    return packInput(input);
  }

  /** The airstrike a bot calls on that tick, if any. Ask right after `bits`. */
  strike(fighter: number): StrikeOrder | undefined {
    return this.order?.fighter === fighter ? this.order.strike : undefined;
  }

  /** The same for the place it wants to change to. */
  swap(fighter: number): SwapOrder | undefined {
    return this.order?.fighter === fighter ? this.order.swap : undefined;
  }
}
