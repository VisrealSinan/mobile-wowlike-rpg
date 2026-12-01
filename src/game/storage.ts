import { CLASSES } from './classes';
import { createStarterEquipment, rollEnemyLoot } from './loot';
import { computeDerivedStats, computeEnemyCopper, computeEnemyXp, xpRequiredForLevel } from './stats';
import { ClassId, Item, OfflineSummary, PlayerState } from './types';
import { getZoneById, QUESTS } from './zones';

const SAVE_KEY = 'emberfall_wowlike_save_v1';

export function createNewPlayer(name: string, classId: ClassId): PlayerState {
  const cls = CLASSES[classId];
  const basePlayer: PlayerState = {
    name: name.trim() || 'Aelindor',
    classId,
    level: 1,
    xp: 0,
    xpToNext: xpRequiredForLevel(1),
    restedXp: 120,
    copper: 150,
    hp: cls.baseHp,
    resource: cls.resourceType === 'rage' ? 0 : cls.baseResource,
    comboPoints: 0,
    potions: 5,
    equipment: createStarterEquipment(classId),
    bag: [],
    talents: {},
    currentZoneId: 'elwynn',
    defeatedBossIds: [],
    activeQuests: { [QUESTS[0].id]: 0 }, // Auto-accept first Northshire quest!
    completedQuestIds: [],
    totalKills: 0,
    autoCombat: false,
    autoSellJunk: false,
    soundEnabled: false, // Muted by default for playing at work!
    lastSavedAt: Date.now(),
  };

  const stats = computeDerivedStats(basePlayer);
  basePlayer.hp = stats.maxHp;
  basePlayer.resource = cls.resourceType === 'rage' ? 0 : stats.maxResource;
  return basePlayer;
}

export function savePlayer(player: PlayerState): void {
  try {
    const payload: PlayerState = { ...player, lastSavedAt: Date.now() };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPlayer(): PlayerState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlayerState;
    if (!parsed || !parsed.classId || !CLASSES[parsed.classId]) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Calculates offline "Inn Rest + Patrol" gains when returning from work/AFK (min 60s, capped at 8 hours).
 */
export function applyOfflineProgress(player: PlayerState): {
  updated: PlayerState;
  summary: OfflineSummary | null;
} {
  const now = Date.now();
  const elapsedSeconds = Math.floor((now - (player.lastSavedAt || now)) / 1000);
  if (elapsedSeconds < 60) {
    return { updated: { ...player, lastSavedAt: now }, summary: null };
  }

  const cappedSeconds = Math.min(elapsedSeconds, 8 * 3600);
  const zone = getZoneById(player.currentZoneId);
  // Roughly 1 patrol kill every 14 seconds away, capped at 180 kills
  const kills = Math.min(180, Math.max(1, Math.floor(cappedSeconds / 14)));
  const avgEnemy = zone.enemies[0];
  const lvl = Math.min(zone.maxLevel, Math.max(zone.minLevel, player.level));

  let xpGained = 0;
  let copperGained = 0;
  const itemsFound: Item[] = [];
  const nextBag = [...player.bag];

  for (let i = 0; i < kills; i++) {
    xpGained += Math.round(computeEnemyXp(lvl, avgEnemy.xpMult) * 0.55);
    copperGained += Math.round(computeEnemyCopper(lvl, avgEnemy.goldMult) * 0.7);
    if (i % 7 === 0 && itemsFound.length < 4 && nextBag.length < 24) {
      const drop = rollEnemyLoot({
        enemyLevel: lvl,
        isBoss: false,
        classId: player.classId,
      });
      if (drop && drop.slot !== 'junk') {
        itemsFound.push(drop);
        nextBag.push(drop);
      }
    }
  }

  const restedGained = Math.min(
    player.xpToNext * 2,
    Math.round((cappedSeconds / 3600) * player.xpToNext * 0.6)
  );

  let level = player.level;
  let xp = player.xp + xpGained;
  let xpToNext = player.xpToNext;
  let restedXp = Math.min(xpToNext * 2, player.restedXp + restedGained);

  while (xp >= xpToNext && level < 30) {
    xp -= xpToNext;
    level += 1;
    xpToNext = xpRequiredForLevel(level);
  }

  const updated: PlayerState = {
    ...player,
    level,
    xp,
    xpToNext,
    restedXp,
    copper: player.copper + copperGained,
    bag: nextBag,
    totalKills: player.totalKills + kills,
    lastSavedAt: now,
  };

  const stats = computeDerivedStats(updated);
  updated.hp = stats.maxHp;

  return {
    updated,
    summary: {
      elapsedSeconds: cappedSeconds,
      kills,
      xpGained,
      restedGained,
      copperGained,
      itemsFound,
    },
  };
}
