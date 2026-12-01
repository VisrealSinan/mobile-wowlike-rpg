import { describe, expect, it } from 'vitest';
import { CLASS_LIST } from './classes';
import { GameEngine } from './engine';
import { formatCurrencyText, generateEquipmentItem, getItemScore } from './loot';
import { computeDerivedStats, getAvailableTalentPoints } from './stats';
import { applyOfflineProgress, createNewPlayer } from './storage';

describe('Emberfall WoW-like RPG Engine', () => {
  it('creates valid heroes for all 4 classes with starter gear and stats', () => {
    for (const cls of CLASS_LIST) {
      const hero = createNewPlayer('TestHero', cls.id);
      const stats = computeDerivedStats(hero);
      expect(hero.level).toBe(1);
      expect(hero.soundEnabled).toBe(false); // Safe for work!
      expect(hero.equipment.weapon).toBeDefined();
      expect(stats.maxHp).toBeGreaterThan(100);
      expect(stats.gearScore).toBeGreaterThan(0);
    }
  });

  it('supports Rogue combo point generation and Eviscerate finisher', () => {
    const rogue = createNewPlayer('Shadow', 'rogue');
    const engine = new GameEngine(rogue);
    engine.summonBoss(); // High-HP target so auto-attacks don't defeat it mid-test
    expect(engine.enemy).not.toBeNull();

    // Cast Sinister Strike -> should award at least 1 combo point
    const castOk = engine.castAbility('sinister_strike');
    expect(castOk).toBe(true);
    expect(engine.player.comboPoints).toBeGreaterThanOrEqual(1);

    // Advance 1.4s past GCD & regen energy
    for (let i = 0; i < 14; i++) engine.tick(0.1);
    const prevHp = engine.enemy?.hp ?? 0;
    const finOk = engine.castAbility('eviscerate');
    expect(finOk).toBe(true);
    expect(engine.player.comboPoints).toBeLessThanOrEqual(2); // 0 unless Ruthlessness
    if (engine.enemy) {
      expect(engine.enemy.hp).toBeLessThan(prevHp);
    }
  });

  it('interrupts enemy spellcasts and stuns the target', () => {
    const war = createNewPlayer('Grom', 'warrior');
    const engine = new GameEngine(war);
    expect(engine.enemy).not.toBeNull();
    if (!engine.enemy) return;

    engine.enemy.casting = {
      name: 'Headbutt Smash',
      progress: 0.5,
      duration: 2.0,
      damageMult: 2.2,
      color: '#ef4444',
      interruptible: true,
    };

    const interrupted = engine.castAbility('pummel');
    expect(interrupted).toBe(true);
    if (engine.enemy) {
      expect(engine.enemy.casting).toBeNull();
      expect(engine.enemy.stunnedRemaining).toBeGreaterThan(1);
    }
  });

  it('runs auto-combat cleanly to slay enemies, earn XP, gold, and level up', () => {
    const mage = createNewPlayer('Jaina', 'mage');
    mage.autoCombat = true;
    const engine = new GameEngine(mage);

    // Simulate 90 seconds of gameplay
    for (let i = 0; i < 900; i++) {
      engine.tick(0.1);
    }

    expect(engine.player.totalKills).toBeGreaterThan(0);
    expect(engine.player.copper).toBeGreaterThan(150);
    expect(engine.player.level >= 2 || engine.player.xp > 0).toBe(true);
    if (engine.player.level >= 2) {
      expect(getAvailableTalentPoints(engine.player)).toBeGreaterThanOrEqual(1);
    }
  });

  it('calculates higher gear score for higher rarity items and formats WoW currency', () => {
    const common = generateEquipmentItem({
      level: 5,
      classId: 'warrior',
      rarity: 'common',
      slot: 'weapon',
    });
    const epic = generateEquipmentItem({
      level: 5,
      classId: 'warrior',
      rarity: 'epic',
      slot: 'weapon',
    });

    expect(getItemScore(epic, 'warrior')).toBeGreaterThan(getItemScore(common, 'warrior'));
    expect(formatCurrencyText(12345)).toBe('1g 23s 45c');
    expect(formatCurrencyText(505)).toBe('5s 5c');
    expect(formatCurrencyText(42)).toBe('42c');
  });

  it('grants offline patrol loot, XP, and Rested XP after being away at work', () => {
    const priest = createNewPlayer('Anduin', 'priest');
    priest.lastSavedAt = Date.now() - 3600 * 1000; // 1 hour ago

    const { updated, summary } = applyOfflineProgress(priest);
    expect(summary).not.toBeNull();
    expect(summary!.kills).toBeGreaterThan(20);
    expect(summary!.xpGained).toBeGreaterThan(0);
    expect(summary!.restedGained).toBeGreaterThan(0);
    expect(updated.totalKills).toBeGreaterThan(0);
    expect(updated.copper).toBeGreaterThan(priest.copper);
  });
});
