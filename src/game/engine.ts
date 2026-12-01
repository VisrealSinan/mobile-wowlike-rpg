import { playSfx } from './audio';
import { CLASSES } from './classes';
import { formatCurrencyText, getItemScore, RARITY_COLORS, rollEnemyLoot } from './loot';
import {
  computeDerivedStats,
  computeEnemyCopper,
  computeEnemyDamage,
  computeEnemyMaxHp,
  computeEnemyXp,
  xpRequiredForLevel,
} from './stats';
import {
  AbilityDef,
  ActiveBuff,
  ActiveCast,
  ActiveEnemy,
  CombatLogEntry,
  DerivedStats,
  EnemyDef,
  FloatingText,
  Item,
  PlayerState,
  VisualEffect,
} from './types';
import { getZoneById, QUESTS } from './zones';

export interface CombatSnapshot {
  player: PlayerState;
  stats: DerivedStats;
  enemy: ActiveEnemy | null;
  gcdRemaining: number;
  gcdDuration: number;
  cooldowns: Record<string, number>;
  activeCast: ActiveCast | null;
  autoSwingProgress: number; // 0..1
  buffs: ActiveBuff[];
  procs: Record<string, number>; // procId -> remaining seconds
  respawnTimer: number;
  deathTimer: number;
  combatLog: CombatLogEntry[];
  lastLootBanner: { item: Item; isUpgrade: boolean; expiresAt: number } | null;
  screenShake: number;
  playerAnim: { kind: 'idle' | 'attack' | 'cast' | 'hit' | 'dead'; timer: number };
  enemyAnim: { kind: 'idle' | 'attack' | 'cast' | 'hit' | 'dead'; timer: number };
  bossQueue: boolean;
}

export class GameEngine {
  player: PlayerState;
  stats: DerivedStats;
  enemy: ActiveEnemy | null = null;
  gcdRemaining = 0;
  gcdDuration = 1.15;
  cooldowns: Record<string, number> = {};
  activeCast: ActiveCast | null = null;
  autoAttackTimer = 0;
  buffs: ActiveBuff[] = [];
  procs: Record<string, number> = {};
  respawnTimer = 0.6;
  deathTimer = 0;
  bossQueue = false;

  floatingTexts: FloatingText[] = [];
  effects: VisualEffect[] = [];
  combatLog: CombatLogEntry[] = [];
  lastLootBanner: { item: Item; isUpgrade: boolean; expiresAt: number } | null = null;

  screenShake = 0;
  playerAnim: { kind: 'idle' | 'attack' | 'cast' | 'hit' | 'dead'; timer: number } = {
    kind: 'idle',
    timer: 0,
  };
  enemyAnim: { kind: 'idle' | 'attack' | 'cast' | 'hit' | 'dead'; timer: number } = {
    kind: 'idle',
    timer: 0,
  };

  private nextId = 1;
  private autoAiDelay = 0;
  private onMutate?: () => void;

  constructor(initialPlayer: PlayerState, onMutate?: () => void) {
    this.player = { ...initialPlayer };
    this.stats = computeDerivedStats(this.player);
    this.player.hp = Math.min(this.stats.maxHp, Math.max(1, this.player.hp));
    this.onMutate = onMutate;
    this.log(`Entered ${getZoneById(this.player.currentZoneId).name}.`, 'system');
    this.spawnNextEnemy(false);
  }

  recalcStats(): void {
    const prevMaxHp = this.stats.maxHp;
    this.stats = computeDerivedStats(this.player);
    if (this.stats.maxHp > prevMaxHp) {
      this.player.hp += this.stats.maxHp - prevMaxHp;
    }
    this.player.hp = Math.min(this.stats.maxHp, this.player.hp);
    const cls = CLASSES[this.player.classId];
    if (cls.resourceType === 'mana') {
      this.player.resource = Math.min(this.stats.maxResource, this.player.resource);
    }
  }

  log(text: string, kind: CombatLogEntry['kind']): void {
    this.combatLog.unshift({
      id: this.nextId++,
      text,
      kind,
      timestamp: Date.now(),
    });
    if (this.combatLog.length > 40) {
      this.combatLog.length = 40;
    }
  }

  spawnFloating(
    text: string,
    x: number,
    y: number,
    color: string,
    opts?: { scale?: number; isCrit?: boolean; maxAge?: number }
  ): void {
    const jitterX = (Math.random() - 0.5) * 0.08;
    this.floatingTexts.push({
      id: this.nextId++,
      text,
      x: Math.max(0.1, Math.min(0.9, x + jitterX)),
      y,
      vy: opts?.isCrit ? -0.14 : -0.1,
      color,
      scale: opts?.scale ?? (opts?.isCrit ? 1.35 : 1.0),
      age: 0,
      maxAge: opts?.maxAge ?? (opts?.isCrit ? 1.25 : 0.95),
      isCrit: opts?.isCrit,
    });
  }

  spawnEffect(
    kind: VisualEffect['kind'],
    color: string,
    duration = 0.42,
    fromPlayer = true
  ): void {
    this.effects.push({
      id: this.nextId++,
      kind,
      color,
      age: 0,
      duration,
      fromPlayer,
    });
  }

  spawnNextEnemy(forceBoss = false): void {
    const zone = getZoneById(this.player.currentZoneId);
    const useBoss = forceBoss || this.bossQueue;
    this.bossQueue = false;

    let def: EnemyDef;
    if (useBoss) {
      def = zone.boss;
    } else {
      // Slightly prefer enemies tied to active quests in this zone so questing feels crisp!
      const activeQuestTargets = Object.keys(this.player.activeQuests)
        .map((qId) => QUESTS.find((q) => q.id === qId))
        .filter((q): q is NonNullable<typeof q> => Boolean(q && q.zoneId === zone.id && q.objectiveType !== 'boss'))
        .map((q) => q.targetEnemyId);

      const questEnemy =
        activeQuestTargets.length > 0 && Math.random() < 0.6
          ? zone.enemies.find((e) => activeQuestTargets.includes(e.id))
          : undefined;
      def = questEnemy ?? zone.enemies[Math.floor(Math.random() * zone.enemies.length)];
    }

    const level =
      def.levelMin + Math.floor(Math.random() * (def.levelMax - def.levelMin + 1));
    const maxHp = computeEnemyMaxHp(level, def.hpMult);

    this.enemy = {
      def,
      level,
      hp: maxHp,
      maxHp,
      attackTimer: def.attackSpeed * 0.65,
      attackSpeed: def.attackSpeed,
      spellCooldown: def.spell ? def.spell.cooldown * 0.5 : 99,
      casting: null,
      dots: [],
      slowedRemaining: 0,
      stunnedRemaining: 0,
      hitFlash: 0,
    };

    this.enemyAnim = { kind: 'idle', timer: 0 };
    if (def.isBoss) {
      this.log(`BOSS ENGAGED: ${def.name} (${def.title ?? 'Boss'})!`, 'enemy');
      if (def.battleCry) {
        this.spawnFloating(`"${def.battleCry}"`, 0.66, 0.24, '#fca5a5', {
          scale: 0.9,
          maxAge: 2.0,
        });
      }
      this.screenShake = 0.28;
    } else if (def.battleCry && Math.random() < 0.35) {
      this.spawnFloating(def.battleCry, 0.7, 0.28, '#fde68a', { scale: 0.82, maxAge: 1.4 });
    }
  }

  summonBoss(): void {
    if (this.deathTimer > 0) return;
    if (this.enemy && this.enemy.def.isBoss) return;
    this.activeCast = null;
    this.spawnNextEnemy(true);
    this.onMutate?.();
  }

  travelToZone(zoneId: string): void {
    const zone = getZoneById(zoneId);
    this.player.currentZoneId = zone.id;
    this.activeCast = null;
    this.bossQueue = false;
    this.respawnTimer = 0;
    this.log(`Traveled to ${zone.name}.`, 'system');
    this.spawnNextEnemy(false);
    this.onMutate?.();
  }

  useHealthPotion(): boolean {
    if (this.deathTimer > 0 || this.player.potions <= 0) return false;
    if (this.player.hp >= this.stats.maxHp) return false;

    this.player.potions -= 1;
    const healAmt = Math.round(this.stats.maxHp * 0.48);
    this.player.hp = Math.min(this.stats.maxHp, this.player.hp + healAmt);
    this.spawnFloating(`+${healAmt}`, 0.26, 0.42, '#4ade80', { scale: 1.2 });
    this.spawnEffect('heal', '#22c55e', 0.5, true);
    this.log(`Drank Healing Potion (+${healAmt} HP).`, 'heal');
    playSfx('heal', this.player.soundEnabled);
    this.onMutate?.();
    return true;
  }

  canUseAbility(ability: AbilityDef): { ok: boolean; reason?: string } {
    if (this.deathTimer > 0) return { ok: false, reason: 'Recovering' };
    if (!this.enemy || this.enemy.hp <= 0) return { ok: false, reason: 'No target' };
    if (this.activeCast) return { ok: false, reason: 'Casting' };
    if (this.gcdRemaining > 0 && ability.effectType !== 'interrupt') {
      return { ok: false, reason: 'GCD' };
    }
    if ((this.cooldowns[ability.id] ?? 0) > 0) return { ok: false, reason: 'Cooldown' };

    const hasProc = Boolean(ability.procConsume && (this.procs[ability.procConsume] ?? 0) > 0);
    if (ability.effectType === 'execute' && !hasProc) {
      if (this.enemy.hp / this.enemy.maxHp > 0.35) {
        return { ok: false, reason: 'Target >35% HP' };
      }
    }
    if (ability.requiresCombo && this.player.comboPoints <= 0) {
      return { ok: false, reason: 'Need Combo' };
    }
    const effectiveCost = hasProc ? 0 : ability.cost;
    if (effectiveCost > 0 && this.player.resource < effectiveCost) {
      return { ok: false, reason: 'Low resource' };
    }
    return { ok: true };
  }

  castAbility(abilityId: string): boolean {
    const cls = CLASSES[this.player.classId];
    const ability = cls.abilities.find((a) => a.id === abilityId);
    if (!ability) return false;
    const check = this.canUseAbility(ability);
    if (!check.ok) return false;

    const hasProc = Boolean(ability.procConsume && (this.procs[ability.procConsume] ?? 0) > 0);
    const hasteFactor = 1 + this.stats.hastePct / 100;
    const gcd = Math.max(0.75, 1.15 / hasteFactor);

    if (ability.effectType !== 'interrupt') {
      this.gcdDuration = gcd;
      this.gcdRemaining = gcd;
    }

    const castTime = hasProc ? 0 : ability.castTime / hasteFactor;
    if (castTime > 0.05) {
      this.activeCast = {
        abilityId: ability.id,
        name: ability.name,
        progress: 0,
        duration: castTime,
        color: ability.color,
      };
      this.playerAnim = { kind: 'cast', timer: castTime };
      playSfx('cast', this.player.soundEnabled);
      this.onMutate?.();
      return true;
    }

    this.resolveAbility(ability, hasProc);
    this.onMutate?.();
    return true;
  }

  private resolveAbility(ability: AbilityDef, consumedProc: boolean): void {
    const cls = CLASSES[this.player.classId];
    const enemy = this.enemy;
    if (!enemy || enemy.hp <= 0) return;

    // Spend or generate resource
    if (consumedProc && ability.procConsume) {
      delete this.procs[ability.procConsume];
    } else if (ability.cost > 0) {
      this.player.resource = Math.max(0, this.player.resource - ability.cost);
    } else if (ability.cost < 0) {
      const gain =
        cls.resourceType === 'mana'
          ? Math.round(this.stats.maxResource * (Math.abs(ability.cost) / 100))
          : Math.abs(ability.cost);
      this.player.resource = Math.min(this.stats.maxResource, this.player.resource + gain);
    }

    // Set cooldown
    if (ability.cooldown > 0) {
      const hasteCd = ability.cooldown / (1 + this.stats.hastePct / 200);
      this.cooldowns[ability.id] = Number(hasteCd.toFixed(2));
    }

    const power =
      ability.school === 'physical' || ability.school === 'poison'
        ? this.stats.attackPower
        : this.stats.spellPower;

    const critBonus = this.getCritBonusMult();
    let critChance = this.stats.critChance;
    if (this.player.classId === 'mage' && enemy.slowedRemaining > 0) {
      critChance += (this.player.talents.mage_shatter ?? 0) * 5;
    }

    const rollCrit = () => Math.random() * 100 < critChance;

    // Handle Shield / Self-Heal
    if (ability.effectType === 'shield' || ability.effectType === 'heal') {
      const shieldVal = Math.round(ability.baseValue + power * ability.powerScale);
      if (ability.buffId && ability.buffDuration) {
        this.upsertBuff({
          id: ability.buffId,
          name: ability.name,
          icon: ability.icon,
          remaining: ability.buffDuration,
          duration: ability.buffDuration,
          color: ability.color,
          shieldAmount: shieldVal,
        });
      }
      const healPct =
        this.player.classId === 'warrior'
          ? 0.18
          : this.player.classId === 'rogue'
            ? 0.22
            : this.player.classId === 'priest'
              ? 0.2
              : 0.08;
      const healAmt = Math.round(this.stats.maxHp * healPct + power * 0.4);
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + healAmt);
      this.spawnFloating(`+${healAmt}`, 0.26, 0.44, '#4ade80', { scale: 1.15 });
      this.spawnFloating(`Shield ${shieldVal}`, 0.26, 0.34, ability.color, { scale: 0.92 });
      this.spawnEffect('shield', ability.color, 0.55, true);
      this.log(`${ability.name} shielded ${shieldVal} and healed ${healAmt}.`, 'heal');
      playSfx('heal', this.player.soundEnabled);
      return;
    }

    // Handle Interrupt
    if (ability.effectType === 'interrupt') {
      let interrupted = false;
      if (enemy.casting && enemy.casting.interruptible) {
        const spellName = enemy.casting.name;
        enemy.casting = null;
        enemy.stunnedRemaining = 1.6;
        interrupted = true;
        this.spawnFloating('INTERRUPTED!', 0.68, 0.25, '#38bdf8', {
          scale: 1.35,
          isCrit: true,
          maxAge: 1.4,
        });
        this.log(`Interrupted ${enemy.def.name}'s ${spellName}!`, 'quest');
        playSfx('interrupt', this.player.soundEnabled);
      }

      const dmg = Math.round(
        (ability.baseValue + power * ability.powerScale) * (interrupted ? 1.6 : 1.0)
      );
      this.applyDamageToEnemy(dmg, false, ability.color, ability.name);
      this.spawnEffect('slash', ability.color, 0.32, true);
      this.playerAnim = { kind: 'attack', timer: 0.28 };
      if (ability.comboGain) {
        this.addComboPoints(ability.comboGain);
      }
      return;
    }

    // Handle DoT
    if (ability.effectType === 'dot') {
      const isCrit = rollCrit();
      const instantDmg = Math.round(
        (ability.baseValue * 0.65 + power * ability.powerScale * 0.45) *
          (isCrit ? critBonus : 1)
      );
      this.applyDamageToEnemy(instantDmg, isCrit, ability.color, ability.name);

      const totalDot = Math.round(ability.baseValue + power * ability.powerScale);
      const ticks = ability.dotTicks ?? 3;
      const duration = ability.dotDuration ?? 9;
      const existing = enemy.dots.find((d) => d.id === ability.id);
      const newDot = {
        id: ability.id,
        name: ability.name,
        school: ability.school,
        damagePerTick: Math.max(2, Math.round(totalDot / ticks)),
        remaining: duration,
        tickInterval: duration / ticks,
        nextTickIn: duration / ticks,
        color: ability.color,
      };
      if (existing) {
        Object.assign(existing, newDot);
      } else {
        enemy.dots.push(newDot);
      }

      if (ability.comboGain) {
        this.addComboPoints(ability.comboGain);
      }
      if (ability.procTrigger === 'hot_streak') {
        const bonusChance = (this.player.talents.mage_hotstreak ?? 0) * 0.12;
        if (isCrit || Math.random() < 0.28 + bonusChance) {
          this.triggerProc('hot_streak', 'HOT STREAK!', '#ff6b00');
        }
      }
      this.spawnEffect(
        ability.school === 'physical' || ability.school === 'poison' ? 'slash' : 'projectile',
        ability.color,
        0.38,
        true
      );
      this.playerAnim = { kind: 'attack', timer: 0.3 };
      return;
    }

    // Handle Finisher (Rogue Eviscerate)
    if (ability.effectType === 'finisher') {
      const cp = Math.max(1, this.player.comboPoints);
      this.player.comboPoints = 0;
      const isCrit = rollCrit();
      const finisherTalentMult = 1 + (this.player.talents.rog_shadowstep ?? 0) * 0.1;
      const raw =
        (ability.baseValue * cp + power * ability.powerScale * cp) *
        finisherTalentMult *
        (isCrit ? critBonus : 1);
      const dmg = Math.round(raw * (0.94 + Math.random() * 0.12));
      this.applyDamageToEnemy(dmg, isCrit, ability.color, `${ability.name} (${cp} CP)`);
      this.spawnEffect('slash', ability.color, 0.42, true);
      this.playerAnim = { kind: 'attack', timer: 0.34 };

      const ruthlessChance = (this.player.talents.rog_ruthless ?? 0) * 0.25;
      if (ruthlessChance > 0 && Math.random() < ruthlessChance) {
        this.addComboPoints(2);
        this.spawnFloating('Ruthlessness +2 CP', 0.28, 0.26, '#fde047', { scale: 0.88 });
      }
      return;
    }

    // Standard Direct Damage & Execute
    const isCrit = rollCrit();
    const variance = 0.93 + Math.random() * 0.14;
    const raw = (ability.baseValue + power * ability.powerScale) * variance * (isCrit ? critBonus : 1);
    const dmg = Math.round(raw);
    this.applyDamageToEnemy(dmg, isCrit, ability.color, ability.name);

    if (ability.id === 'frostbolt') {
      enemy.slowedRemaining = 5;
    }
    if (ability.comboGain) {
      this.addComboPoints(isCrit ? ability.comboGain + 1 : ability.comboGain);
    }

    // Procs
    if (this.player.classId === 'warrior' && ability.id !== 'execute') {
      const sdChance = 0.14 + (this.player.talents.war_sudden_death ?? 0) * 0.1;
      if (Math.random() < sdChance) {
        this.triggerProc('sudden_death', 'SUDDEN DEATH!', '#ef4444');
      }
    } else if (this.player.classId === 'mage' && ability.id !== 'pyroblast') {
      const hsChance = (isCrit ? 0.45 : 0.12) + (this.player.talents.mage_hotstreak ?? 0) * 0.12;
      if (Math.random() < hsChance) {
        this.triggerProc('hot_streak', 'HOT STREAK!', '#ff6b00');
      }
    } else if (this.player.classId === 'priest' && ability.id === 'smite') {
      const solChance = 0.22 + (this.player.talents.pri_surge ?? 0) * 0.12;
      if (Math.random() < solChance) {
        this.triggerProc('surge_of_light', 'SURGE OF LIGHT!', '#fde047');
      }
    }

    this.spawnEffect(
      ability.school === 'physical' ? 'slash' : ability.id === 'pyroblast' ? 'nova' : 'projectile',
      ability.color,
      0.4,
      true
    );
    this.playerAnim = { kind: 'attack', timer: 0.3 };
  }

  private getCritBonusMult(): number {
    let mult = 1.65;
    if (this.player.classId === 'mage') {
      mult += (this.player.talents.mage_combustion ?? 0) * 0.15;
    } else if (this.player.classId === 'rogue') {
      mult += (this.player.talents.rog_lethality ?? 0) * 0.14;
    }
    return mult;
  }

  private triggerProc(procId: string, label: string, color: string): void {
    this.procs[procId] = 8;
    this.spawnFloating(label, 0.28, 0.24, color, { scale: 1.12, isCrit: true, maxAge: 1.3 });
  }

  private addComboPoints(count: number): void {
    if (this.player.classId !== 'rogue') return;
    this.player.comboPoints = Math.min(5, this.player.comboPoints + count);
  }

  private upsertBuff(buff: ActiveBuff): void {
    const idx = this.buffs.findIndex((b) => b.id === buff.id);
    if (idx >= 0) {
      this.buffs[idx] = buff;
    } else {
      this.buffs.push(buff);
    }
  }

  private applyDamageToEnemy(
    amount: number,
    isCrit: boolean,
    color: string,
    sourceName: string
  ): void {
    if (!this.enemy || this.enemy.hp <= 0) return;
    const dmg = Math.max(1, Math.round(amount));
    this.enemy.hp = Math.max(0, this.enemy.hp - dmg);
    this.enemy.hitFlash = 0.18;
    this.enemyAnim = { kind: 'hit', timer: 0.18 };

    // Vampiric Embrace healing for Priest
    if (this.player.classId === 'priest') {
      const vampRank = this.player.talents.pri_vampiric ?? 0;
      if (vampRank > 0) {
        const leech = Math.max(1, Math.round(dmg * vampRank * 0.06));
        this.player.hp = Math.min(this.stats.maxHp, this.player.hp + leech);
      }
    }

    this.spawnFloating(
      isCrit ? `${dmg}!` : `${dmg}`,
      0.7,
      0.38,
      isCrit ? '#facc15' : color,
      { isCrit, scale: isCrit ? 1.42 : 1.0 }
    );

    if (isCrit) {
      this.screenShake = Math.max(this.screenShake, 0.18);
      this.log(`CRIT! ${sourceName} hit ${this.enemy.def.name} for ${dmg}!`, 'crit');
      playSfx('crit', this.player.soundEnabled);
    } else {
      this.log(`${sourceName} hit ${this.enemy.def.name} for ${dmg}.`, 'damage');
      playSfx('hit', this.player.soundEnabled);
    }

    if (this.enemy.hp <= 0) {
      this.handleEnemyDefeated();
    }
  }

  private handleEnemyDefeated(): void {
    const enemy = this.enemy;
    if (!enemy) return;
    this.activeCast = null;
    this.enemyAnim = { kind: 'dead', timer: 0.7 };
    this.player.totalKills += 1;

    // XP (double while rested!)
    let xpGain = computeEnemyXp(enemy.level, enemy.def.xpMult);
    if (this.player.restedXp > 0) {
      const bonus = Math.min(xpGain, this.player.restedXp);
      xpGain += bonus;
      this.player.restedXp = Math.max(0, this.player.restedXp - bonus);
    }

    const copperGain = computeEnemyCopper(enemy.level, enemy.def.goldMult);
    this.player.copper += copperGain;
    this.spawnFloating(`+${xpGain} XP`, 0.28, 0.3, '#c084fc', { scale: 1.0, maxAge: 1.3 });
    this.spawnFloating(`+${formatCurrencyText(copperGain)}`, 0.7, 0.24, '#fbbf24', {
      scale: 0.92,
      maxAge: 1.3,
    });

    // Boss tracking
    if (enemy.def.isBoss && !this.player.defeatedBossIds.includes(enemy.def.id)) {
      this.player.defeatedBossIds.push(enemy.def.id);
    }

    // Quest progress
    for (const qId of Object.keys(this.player.activeQuests)) {
      const quest = QUESTS.find((q) => q.id === qId);
      if (!quest) continue;
      if (quest.targetEnemyId === enemy.def.id) {
        const cur = this.player.activeQuests[qId] ?? 0;
        if (cur < quest.requiredCount) {
          this.player.activeQuests[qId] = cur + 1;
          const next = cur + 1;
          this.log(
            `Quest: ${quest.title} (${next}/${quest.requiredCount})${next >= quest.requiredCount ? ' — Ready to turn in!' : ''}`,
            'quest'
          );
          if (next >= quest.requiredCount) {
            playSfx('quest', this.player.soundEnabled);
          }
        }
      }
    }

    // Loot Roll
    const drop = rollEnemyLoot({
      enemyLevel: enemy.level,
      isBoss: Boolean(enemy.def.isBoss),
      classId: this.player.classId,
      signatureName: enemy.def.signatureLootName,
      signatureSlot: enemy.def.signatureLootSlot,
      signatureFlavor: enemy.def.signatureLootFlavor,
    });

    if (drop) {
      if (drop.slot === 'junk' && this.player.autoSellJunk) {
        this.player.copper += drop.value;
        this.log(`Auto-sold ${drop.name} (+${formatCurrencyText(drop.value)}).`, 'loot');
      } else if (this.player.bag.length < 24) {
        this.player.bag.push(drop);
        const equipped = drop.slot !== 'junk' ? this.player.equipment[drop.slot] : undefined;
        const isUpgrade =
          drop.slot !== 'junk' &&
          (!equipped ||
            getItemScore(drop, this.player.classId) > getItemScore(equipped, this.player.classId));

        this.lastLootBanner = {
          item: drop,
          isUpgrade,
          expiresAt: Date.now() + 4500,
        };
        this.spawnEffect('loot', RARITY_COLORS[drop.rarity], 0.7, false);
        this.log(`Looted [${drop.name}]${isUpgrade ? ' (UPGRADE!)' : ''}`, 'loot');
        playSfx('loot', this.player.soundEnabled);
      } else {
        this.player.copper += drop.value;
        this.log(`Bag full! Sold ${drop.name} for ${formatCurrencyText(drop.value)}.`, 'loot');
      }
    }

    // Small potion drop chance
    if (Math.random() < (enemy.def.isBoss ? 0.9 : 0.14) && this.player.potions < 20) {
      this.player.potions += 1;
      this.log('Found a Minor Healing Potion!', 'loot');
    }

    // Grant XP & handle level-ups
    this.grantXp(xpGain);

    this.respawnTimer = enemy.def.isBoss ? 2.1 : 1.25;
    this.enemy = null;
  }

  grantXp(amount: number): void {
    this.player.xp += amount;
    while (this.player.xp >= this.player.xpToNext && this.player.level < 30) {
      this.player.xp -= this.player.xpToNext;
      this.player.level += 1;
      this.player.xpToNext = xpRequiredForLevel(this.player.level);
      this.recalcStats();
      this.player.hp = this.stats.maxHp;
      const cls = CLASSES[this.player.classId];
      if (cls.resourceType === 'mana') {
        this.player.resource = this.stats.maxResource;
      }
      this.spawnFloating(`LEVEL ${this.player.level}!`, 0.28, 0.2, '#facc15', {
        scale: 1.6,
        isCrit: true,
        maxAge: 2.0,
      });
      this.spawnEffect('levelup', '#facc15', 1.2, true);
      this.log(`DING! You reached Level ${this.player.level}! (+1 Talent Point)`, 'quest');
      playSfx('levelup', this.player.soundEnabled);
    }
  }

  private applyEnemyDamageToPlayer(rawDamage: number, label?: string): void {
    let dmg = Math.max(1, Math.round(rawDamage * (1 - this.stats.armorMitigation)));

    // Priest Shadowform damage reduction
    if (this.player.classId === 'priest') {
      const sf = this.player.talents.pri_shadowform ?? 0;
      if (sf > 0) dmg = Math.max(1, Math.round(dmg * (1 - sf * 0.05)));
    }

    // Absorb via active shields
    for (const buff of this.buffs) {
      if (buff.shieldAmount && buff.shieldAmount > 0 && dmg > 0) {
        const absorbed = Math.min(buff.shieldAmount, dmg);
        buff.shieldAmount -= absorbed;
        dmg -= absorbed;
        if (absorbed > 0) {
          this.spawnFloating(`Absorbed ${absorbed}`, 0.26, 0.36, '#93c5fd', { scale: 0.85 });
        }
      }
    }
    this.buffs = this.buffs.filter((b) => b.shieldAmount === undefined || b.shieldAmount > 0);

    // Warrior builds Rage on taking damage
    if (this.player.classId === 'warrior') {
      this.player.resource = Math.min(this.stats.maxResource, this.player.resource + 6);
    }

    if (dmg > 0) {
      this.player.hp = Math.max(0, this.player.hp - dmg);
      this.playerAnim = { kind: 'hit', timer: 0.2 };
      this.spawnFloating(`-${dmg}`, 0.26, 0.44, '#f87171', { scale: label ? 1.25 : 1.0 });
      if (label) {
        this.screenShake = Math.max(this.screenShake, 0.22);
        this.log(`${this.enemy?.def.name ?? 'Enemy'}'s ${label} hit you for ${dmg}!`, 'enemy');
      }
    }

    if (this.player.hp <= 0) {
      this.activeCast = null;
      this.deathTimer = 3.0;
      this.playerAnim = { kind: 'dead', timer: 3.0 };
      this.log('You fell in battle! Spirit Healer reviving you in 3s...', 'enemy');
      playSfx('death', this.player.soundEnabled);
    }
  }

  tick(rawDt: number): void {
    const dt = Math.min(0.15, Math.max(0, rawDt));
    const cls = CLASSES[this.player.classId];

    // Visual animations decay
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt);
    if (this.playerAnim.timer > 0) {
      this.playerAnim.timer = Math.max(0, this.playerAnim.timer - dt);
      if (this.playerAnim.timer === 0 && this.deathTimer <= 0) this.playerAnim.kind = 'idle';
    }
    if (this.enemyAnim.timer > 0) {
      this.enemyAnim.timer = Math.max(0, this.enemyAnim.timer - dt);
      if (this.enemyAnim.timer === 0) this.enemyAnim.kind = 'idle';
    }

    // Floating texts & effects
    for (const ft of this.floatingTexts) {
      ft.age += dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.96;
    }
    this.floatingTexts = this.floatingTexts.filter((f) => f.age < f.maxAge);

    for (const fx of this.effects) {
      fx.age += dt;
    }
    this.effects = this.effects.filter((fx) => fx.age < fx.duration);

    if (this.lastLootBanner && Date.now() > this.lastLootBanner.expiresAt) {
      this.lastLootBanner = null;
    }

    // Cooldowns & GCD & Procs & Buffs
    if (this.gcdRemaining > 0) this.gcdRemaining = Math.max(0, this.gcdRemaining - dt);
    for (const key of Object.keys(this.cooldowns)) {
      this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt);
      if (this.cooldowns[key] <= 0) delete this.cooldowns[key];
    }
    for (const key of Object.keys(this.procs)) {
      this.procs[key] = Math.max(0, this.procs[key] - dt);
      if (this.procs[key] <= 0) delete this.procs[key];
    }
    for (const b of this.buffs) {
      b.remaining = Math.max(0, b.remaining - dt);
    }
    this.buffs = this.buffs.filter((b) => b.remaining > 0);

    // Spirit Healer recovery
    if (this.deathTimer > 0) {
      this.deathTimer = Math.max(0, this.deathTimer - dt);
      if (this.deathTimer === 0) {
        this.player.hp = this.stats.maxHp;
        this.player.resource = cls.resourceType === 'rage' ? 0 : this.stats.maxResource;
        this.playerAnim = { kind: 'idle', timer: 0 };
        this.log('Revived at full health by the Spirit Healer!', 'heal');
        this.spawnEffect('heal', '#facc15', 0.8, true);
        this.spawnNextEnemy(false);
      }
      return;
    }

    // Between-pull respawn & quick food/drink regen
    if (!this.enemy) {
      const hpRegen = this.stats.maxHp * 0.24 * dt;
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + hpRegen);
      if (cls.resourceType === 'mana') {
        this.player.resource = Math.min(
          this.stats.maxResource,
          this.player.resource + this.stats.maxResource * 0.25 * dt
        );
      } else if (cls.resourceType === 'energy') {
        this.player.resource = Math.min(this.stats.maxResource, this.player.resource + 22 * dt);
      }
      this.respawnTimer = Math.max(0, this.respawnTimer - dt);
      if (this.respawnTimer <= 0) {
        this.spawnNextEnemy(false);
      }
      return;
    }

    // In-combat passive resource regen
    if (cls.resourceType === 'energy') {
      const vigorMult = 1 + (this.player.talents.rog_vigor ?? 0) * 0.15;
      this.player.resource = Math.min(
        this.stats.maxResource,
        this.player.resource + 14.5 * vigorMult * dt
      );
    } else if (cls.resourceType === 'mana') {
      const manaTalentMult =
        1 +
        (this.player.talents.mage_clarity ?? 0) * 0.2 +
        (this.player.talents.pri_meditation ?? 0) * 0.25;
      this.player.resource = Math.min(
        this.stats.maxResource,
        this.player.resource + this.stats.maxResource * 0.055 * manaTalentMult * dt
      );
    }

    // Active Player Spell Cast
    if (this.activeCast) {
      this.activeCast.progress += dt;
      if (this.activeCast.progress >= this.activeCast.duration) {
        const finishedId = this.activeCast.abilityId;
        this.activeCast = null;
        const ability = cls.abilities.find((a) => a.id === finishedId);
        if (ability) {
          this.resolveAbility(ability, false);
        }
      }
    }

    if (!this.enemy) return;

    // Auto-Attack Swing Timer
    const effectiveSwing = cls.attackSpeed / (1 + this.stats.hastePct / 100);
    this.autoAttackTimer += dt;
    if (this.autoAttackTimer >= effectiveSwing && !this.activeCast) {
      this.autoAttackTimer = 0;
      const isMelee = cls.id === 'warrior' || cls.id === 'rogue';
      const power = isMelee ? this.stats.attackPower : this.stats.spellPower;
      const baseAuto = isMelee ? 6 + power * 0.58 : 4 + power * 0.34;
      const isCrit = Math.random() * 100 < this.stats.critChance;
      const dmg = Math.round(baseAuto * (0.9 + Math.random() * 0.2) * (isCrit ? 1.55 : 1));

      if (cls.resourceType === 'rage') {
        const rageGain = 13 + (this.player.talents.war_anger ?? 0) * 4 + (isCrit ? 6 : 0);
        this.player.resource = Math.min(this.stats.maxResource, this.player.resource + rageGain);
      }

      this.playerAnim = { kind: 'attack', timer: 0.22 };
      this.spawnEffect(isMelee ? 'slash' : 'projectile', isMelee ? '#e2e8f0' : cls.color, 0.28, true);
      this.applyDamageToEnemy(dmg, isCrit, '#f1f5f9', isMelee ? 'Auto Attack' : 'Wand Shot');

      if (!this.enemy) return;
    }

    // Enemy DoTs
    for (const dot of this.enemy.dots) {
      dot.remaining -= dt;
      dot.nextTickIn -= dt;
      if (dot.nextTickIn <= 0 && this.enemy) {
        dot.nextTickIn += dot.tickInterval;
        this.applyDamageToEnemy(dot.damagePerTick, false, dot.color, dot.name);
        if (this.player.classId === 'priest' && dot.id === 'sw_pain') {
          const solChance = 0.1 + (this.player.talents.pri_surge ?? 0) * 0.12;
          if (Math.random() < solChance) {
            this.triggerProc('surge_of_light', 'SURGE OF LIGHT!', '#fde047');
          }
        }
        if (!this.enemy) return;
      }
    }
    this.enemy.dots = this.enemy.dots.filter((d) => d.remaining > 0);

    // Enemy Status Timers & Actions
    if (this.enemy.hitFlash > 0) this.enemy.hitFlash = Math.max(0, this.enemy.hitFlash - dt);
    if (this.enemy.slowedRemaining > 0) {
      this.enemy.slowedRemaining = Math.max(0, this.enemy.slowedRemaining - dt);
    }

    if (this.enemy.stunnedRemaining > 0) {
      this.enemy.stunnedRemaining = Math.max(0, this.enemy.stunnedRemaining - dt);
    } else {
      const slowMult = this.enemy.slowedRemaining > 0 ? 0.75 : 1.0;

      // Enemy Spellcasting
      if (this.enemy.casting) {
        this.enemy.casting.progress += dt * slowMult;
        if (this.enemy.casting.progress >= this.enemy.casting.duration) {
          const spell = this.enemy.casting;
          this.enemy.casting = null;
          this.enemy.spellCooldown = this.enemy.def.spell?.cooldown ?? 8;
          const spellDmg = computeEnemyDamage(this.enemy.level, this.enemy.def.dmgMult * spell.damageMult);
          this.enemyAnim = { kind: 'attack', timer: 0.35 };
          this.spawnEffect('boss_blast', spell.color, 0.45, false);
          this.applyEnemyDamageToPlayer(spellDmg, spell.name);
        }
      } else {
        // Enemy Spell Cooldown
        if (this.enemy.def.spell) {
          this.enemy.spellCooldown -= dt;
          if (this.enemy.spellCooldown <= 0) {
            const s = this.enemy.def.spell;
            this.enemy.casting = {
              name: s.name,
              progress: 0,
              duration: s.castTime,
              damageMult: s.damageMult,
              color: s.color,
              interruptible: s.interruptible,
            };
            this.enemyAnim = { kind: 'cast', timer: s.castTime };
          }
        }

        // Enemy Auto-Attack
        this.enemy.attackTimer -= dt * slowMult;
        if (this.enemy.attackTimer <= 0 && this.enemy && !this.enemy.casting) {
          this.enemy.attackTimer = this.enemy.attackSpeed;
          const enemyDmg = computeEnemyDamage(this.enemy.level, this.enemy.def.dmgMult);
          this.enemyAnim = { kind: 'attack', timer: 0.25 };
          this.applyEnemyDamageToPlayer(enemyDmg);
        }
      }
    }

    // Smart Auto-Combat AI
    if (this.player.autoCombat && this.enemy && this.deathTimer <= 0) {
      this.autoAiDelay -= dt;
      if (this.autoAiDelay <= 0) {
        this.autoAiDelay = 0.28;
        this.runAutoCombatStep();
      }
    }
  }

  private runAutoCombatStep(): void {
    const cls = CLASSES[this.player.classId];
    const enemy = this.enemy;
    if (!enemy) return;

    // 1. Emergency Health Potion below 32% HP
    if (this.player.hp / this.stats.maxHp < 0.32 && this.player.potions > 0) {
      this.useHealthPotion();
      return;
    }

    // 2. Interrupt enemy spell immediately!
    const interruptAbility = cls.abilities.find((a) => a.effectType === 'interrupt');
    if (enemy.casting && enemy.casting.interruptible && interruptAbility) {
      if (this.canUseAbility(interruptAbility).ok) {
        this.castAbility(interruptAbility.id);
        return;
      }
    }

    if (this.activeCast || this.gcdRemaining > 0) return;

    // 3. Defensive shield / self-heal below 62% HP
    const shieldAbility = cls.abilities.find((a) => a.effectType === 'shield');
    if (
      shieldAbility &&
      this.player.hp / this.stats.maxHp < 0.62 &&
      this.canUseAbility(shieldAbility).ok
    ) {
      this.castAbility(shieldAbility.id);
      return;
    }

    // 4. Consume active procs (Hot Streak / Sudden Death / Surge of Light)
    const procAbility = cls.abilities.find(
      (a) => a.procConsume && (this.procs[a.procConsume] ?? 0) > 0 && this.canUseAbility(a).ok
    );
    if (procAbility) {
      this.castAbility(procAbility.id);
      return;
    }

    // 5. Execute or 4+ Combo Point Finisher
    const executeOrFinisher = cls.abilities.find((a) => {
      if (a.effectType === 'execute') return this.canUseAbility(a).ok;
      if (a.effectType === 'finisher') return this.player.comboPoints >= 4 && this.canUseAbility(a).ok;
      return false;
    });
    if (executeOrFinisher) {
      this.castAbility(executeOrFinisher.id);
      return;
    }

    // 6. Refresh DoT if missing
    const dotAbility = cls.abilities.find(
      (a) =>
        a.effectType === 'dot' &&
        !enemy.dots.some((d) => d.id === a.id) &&
        this.canUseAbility(a).ok
    );
    if (dotAbility) {
      this.castAbility(dotAbility.id);
      return;
    }

    // 7. Use resource generator / interrupt on low mana or rage
    if (
      interruptAbility &&
      interruptAbility.cost < 0 &&
      this.player.resource / this.stats.maxResource < 0.45 &&
      !enemy.def.spell &&
      this.canUseAbility(interruptAbility).ok
    ) {
      this.castAbility(interruptAbility.id);
      return;
    }

    // 8. Heavy nuke off CD or primary filler
    const heavyNuke = cls.abilities[4];
    if (
      heavyNuke &&
      heavyNuke.effectType === 'damage' &&
      !heavyNuke.procConsume &&
      this.canUseAbility(heavyNuke).ok
    ) {
      this.castAbility(heavyNuke.id);
      return;
    }

    const filler = cls.abilities[0];
    if (filler && this.canUseAbility(filler).ok) {
      this.castAbility(filler.id);
    }
  }

  getSnapshot(): CombatSnapshot {
    const cls = CLASSES[this.player.classId];
    const effectiveSwing = cls.attackSpeed / (1 + this.stats.hastePct / 100);
    return {
      player: { ...this.player },
      stats: { ...this.stats },
      enemy: this.enemy
        ? {
            ...this.enemy,
            dots: [...this.enemy.dots],
            casting: this.enemy.casting ? { ...this.enemy.casting } : null,
          }
        : null,
      gcdRemaining: this.gcdRemaining,
      gcdDuration: this.gcdDuration,
      cooldowns: { ...this.cooldowns },
      activeCast: this.activeCast ? { ...this.activeCast } : null,
      autoSwingProgress: Math.min(1, this.autoAttackTimer / effectiveSwing),
      buffs: [...this.buffs],
      procs: { ...this.procs },
      respawnTimer: this.respawnTimer,
      deathTimer: this.deathTimer,
      combatLog: [...this.combatLog],
      lastLootBanner: this.lastLootBanner ? { ...this.lastLootBanner } : null,
      screenShake: this.screenShake,
      playerAnim: { ...this.playerAnim },
      enemyAnim: { ...this.enemyAnim },
      bossQueue: this.bossQueue,
    };
  }
}
