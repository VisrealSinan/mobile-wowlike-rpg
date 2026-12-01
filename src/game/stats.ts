import { CLASSES } from './classes';
import { getItemScore } from './loot';
import { DerivedStats, PlayerState } from './types';

export function xpRequiredForLevel(level: number): number {
  return Math.round(120 * Math.pow(level, 1.55) + level * 40);
}

export function getSpentTalentPoints(talents: Record<string, number>): number {
  return Object.values(talents).reduce((sum, v) => sum + (v || 0), 0);
}

export function getTotalTalentPoints(level: number): number {
  return Math.max(0, level - 1);
}

export function getAvailableTalentPoints(player: PlayerState): number {
  return Math.max(0, getTotalTalentPoints(player.level) - getSpentTalentPoints(player.talents));
}

export function computeDerivedStats(player: PlayerState): DerivedStats {
  const cls = CLASSES[player.classId];
  const lvl = player.level;
  const t = player.talents;

  let str = 6 + (cls.primaryStat === 'str' ? lvl * 3 : lvl);
  let agi = 6 + (cls.primaryStat === 'agi' ? lvl * 3 : lvl);
  let int = 6 + (cls.primaryStat === 'int' ? lvl * 3 : lvl);
  let sta = 8 + lvl * 2;
  let armor = cls.id === 'warrior' ? 35 + lvl * 10 : cls.id === 'rogue' ? 22 + lvl * 6 : 12 + lvl * 4;
  let crit = 6 + lvl * 0.25;
  let haste = 0;
  let gearScore = 0;

  for (const item of Object.values(player.equipment)) {
    if (!item) continue;
    str += item.stats.str ?? 0;
    agi += item.stats.agi ?? 0;
    int += item.stats.int ?? 0;
    sta += item.stats.sta ?? 0;
    armor += item.stats.armor ?? 0;
    crit += item.stats.crit ?? 0;
    haste += item.stats.haste ?? 0;
    gearScore += getItemScore(item, player.classId);
  }

  // Talent bonuses
  if (player.classId === 'warrior') {
    crit += (t.war_cruelty ?? 0) * 4;
    sta += (t.war_toughness ?? 0) * 3;
    armor = Math.round(armor * (1 + (t.war_toughness ?? 0) * 0.15));
    haste += (t.war_flurry ?? 0) * 5;
  } else if (player.classId === 'mage') {
    int += (t.mage_clarity ?? 0) * 4;
    haste += (t.mage_haste ?? 0) * 6;
    crit += (t.mage_ignite ?? 0) * 2.5;
  } else if (player.classId === 'rogue') {
    crit += (t.rog_malice ?? 0) * 4.5;
    haste += (t.rog_slice ?? 0) * 6;
    agi += (t.rog_shadowstep ?? 0) * 5;
  } else if (player.classId === 'priest') {
    int += (t.pri_meditation ?? 0) * 3;
    haste += (t.pri_haste ?? 0) * 5;
    crit += (t.pri_haste ?? 0) * 3;
  }

  const maxHp = Math.round(cls.baseHp + (lvl - 1) * cls.hpPerLevel + sta * 7);
  const maxResource =
    cls.resourceType === 'mana'
      ? Math.round(cls.baseResource + (lvl - 1) * cls.resourcePerLevel + int * 4)
      : cls.baseResource;

  let attackPower = Math.round(
    (cls.primaryStat === 'str' ? str * 2.4 : agi * 2.2) + lvl * 4
  );
  let spellPower = Math.round(int * 2.35 + lvl * 4);

  if (player.classId === 'warrior') {
    attackPower = Math.round(attackPower * (1 + (t.war_titan ?? 0) * 0.08));
  }
  if (player.classId === 'mage') {
    spellPower = Math.round(spellPower * (1 + (t.mage_ignite ?? 0) * 0.07));
  }
  if (player.classId === 'priest') {
    spellPower = Math.round(
      spellPower * (1 + (t.pri_weaving ?? 0) * 0.07 + (t.pri_shadowform ?? 0) * 0.1)
    );
  }

  const critChance = Math.min(75, Number((crit + agi * 0.08 + int * 0.05).toFixed(1)));
  const hastePct = Math.min(60, Number(haste.toFixed(1)));
  const armorMitigation = Math.min(0.65, armor / (armor + 180 + lvl * 28));

  return {
    str,
    agi,
    int,
    sta,
    armor,
    maxHp,
    maxResource,
    attackPower,
    spellPower,
    critChance,
    hastePct,
    armorMitigation,
    gearScore,
  };
}

export function computeEnemyMaxHp(level: number, hpMult: number): number {
  const base = 70 + level * 32 + Math.pow(level, 1.85) * 8;
  return Math.round(base * hpMult);
}

export function computeEnemyDamage(level: number, dmgMult: number): number {
  const base = 7 + level * 4.2 + Math.pow(level, 1.38) * 1.4;
  return Math.round(base * dmgMult);
}

export function computeEnemyXp(level: number, xpMult: number): number {
  const base = 26 + level * 15 + Math.pow(level, 1.35) * 4;
  return Math.round(base * xpMult);
}

export function computeEnemyCopper(level: number, goldMult: number): number {
  const base = 18 + level * 22 + Math.pow(level, 1.5) * 6;
  return Math.round(base * goldMult * (0.85 + Math.random() * 0.3));
}
