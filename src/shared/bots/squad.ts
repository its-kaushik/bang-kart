import type { World } from '../combat/types';
import type { ArenaMap } from '../map';
import { packInput } from '../net/rules';
import { Bot, type Huddle } from './bot';
import { navOf } from './nav';
import { SKILLS, type BotLevel } from './skills';

/** The bots of one match. */
export class Squad {
  private bots = new Map<number, Bot>();
  private huddle: Huddle = { hunting: new Map(), searchedAt: -1 };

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
    return bot ? packInput(bot.step(world)) : 0;
  }
}
