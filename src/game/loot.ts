import { CLASSES } from './classes';
import { ClassId, EquipSlot, Item, ItemStats, Rarity } from './types';

export const RARITY_COLORS: Record<Rarity, string> = {
  poor: '#9d9d9d',
  common: '#f3f4f6',
  uncommon: '#1eff00',
  rare: '#0084ff',
  epic: '#b84dff',
  legendary: '#ff8c1a',
};

export const RARITY_LABELS: Record<Rarity, string> = {
  poor: 'Poor',
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

export const RARITY_MULT: Record<Rarity, number> = {
  poor: 0.6,
  common: 1.0,
  uncommon: 1.35,
  rare: 1.75,
  epic: 2.25,
  legendary: 2.9,
};

export const SLOT_ICONS: Record<EquipSlot | 'junk', string> = {
  weapon: '⚔️',
  helm: '🪖',
  chest: '🦺',
  gloves: '🧤',
  boots: '🥾',
  ring: '💍',
  trinket: '🔮',
  junk: '🪨',
};

export const SLOT_LABELS: Record<EquipSlot, string> = {
  weapon: 'Weapon',
  helm: 'Helm',
  chest: 'Chest',
  gloves: 'Gloves',
  boots: 'Boots',
  ring: 'Ring',
  trinket: 'Trinket',
};

const ALL_SLOTS: EquipSlot[] = ['weapon', 'helm', 'chest', 'gloves', 'boots', 'ring', 'trinket'];

const PREFIXES: Record<Rarity, string[]> = {
  poor: ['Cracked', 'Rusted', 'Tattered', 'Bent'],
  common: ['Worn', 'Sturdy', 'Traveler’s', 'Militia'],
  uncommon: ['Tempered', 'Runed', 'Gilded', 'Vanguard', 'Spellwoven'],
  rare: ['Heroic', 'Stormforged', 'Arcanite', 'Shadowcraft', 'Valor'],
  epic: ['Dreadnaught', 'Netherwind', 'Bloodfang', 'Prophecy', 'Molten'],
  legendary: ['Sulfuron', 'Thunderfury', 'Atiesh’s', 'Emberlord’s'],
};

const SLOT_NOUNS: Record<EquipSlot, Record<ClassId, string[]>> = {
  weapon: {
    warrior: ['Claymore', 'Battleaxe', 'Greatsword', 'Warhammer'],
    mage: ['Spellstaff', 'Archmage Staff', 'Crystal Wand', 'Frostfire Rod'],
    rogue: ['Kris', 'Dirk', 'Shadowblade', 'Sabre'],
    priest: ['Scepter', 'Benediction Staff', 'Censer', 'Holy Mace'],
  },
  helm: {
    warrior: ['Greathelm', 'Plate Helm', 'Barbute'],
    mage: ['Cowl', 'Silk Hat', 'Diadem'],
    rogue: ['Mask', 'Leather Hood', 'Visor'],
    priest: ['Circlet', 'Mitre', 'Halo'],
  },
  chest: {
    warrior: ['Breastplate', 'Cuirass', 'Hauberk'],
    mage: ['Vestments', 'Archmage Robe', 'Silk Tunic'],
    rogue: ['Jerkin', 'Shadow Tunic', 'Brigandine'],
    priest: ['Raiment', 'Vestments', 'Chasuble'],
  },
  gloves: {
    warrior: ['Gauntlets', 'Plate Crushers', 'Vambraces'],
    mage: ['Silk Gloves', 'Spellwraps', 'Mitts'],
    rogue: ['Grips', 'Leather Gloves', 'Handwraps'],
    priest: ['Handwraps', 'Devout Gloves', 'Cuffs'],
  },
  boots: {
    warrior: ['Sabatons', 'Plate Greaves', 'Warboots'],
    mage: ['Slippers', 'Silk Boots', 'Sandals'],
    rogue: ['Treads', 'Shadow Boots', 'Footpads'],
    priest: ['Sandals', 'Devout Boots', 'Treads'],
  },
  ring: {
    warrior: ['Signet', 'Iron Band', 'Ring'],
    mage: ['Band', 'Arcane Loop', 'Signet'],
    rogue: ['Ring', 'Shadow Band', 'Seal'],
    priest: ['Signet', 'Hallowed Ring', 'Loop'],
  },
  trinket: {
    warrior: ['Insignia', 'Warhorn', 'Talisman'],
    mage: ['Charm', 'Mana Prism', 'Focus'],
    rogue: ['Lucky Coin', 'Venom Vial', 'Emblem'],
    priest: ['Relic', 'Prayer Bead', 'Chalice'],
  },
};

const SUFFIXES: Record<ClassId, string[]> = {
  warrior: ['of the Bear', 'of the Boar', 'of the Tiger', 'of Power'],
  mage: ['of the Owl', 'of the Eagle', 'of Sorcery', 'of the Phoenix'],
  rogue: ['of the Monkey', 'of the Tiger', 'of the Falcon', 'of Shadows'],
  priest: ['of the Owl', 'of the Whale', 'of the Prophet', 'of Devotion'],
};

const JUNK_NAMES = [
  'Melted Wax Stub',
  'Chipped Wolf Fang',
  'Torn Red Rag',
  'Rusted Cogwheel',
  'Cracked Femur',
  'Soggy Parchment',
  'Singed Cinder Rock',
  'Broken Kobold Pick',
];

let uidCounter = 1;
export function nextItemId(): string {
  uidCounter += 1;
  return `itm_${Date.now().toString(36)}_${uidCounter}_${Math.floor(Math.random() * 9999)}`;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateEquipmentItem(params: {
  level: number;
  classId: ClassId;
  rarity: Rarity;
  slot?: EquipSlot;
  customName?: string;
  flavor?: string;
}): Item {
  const { level, classId, rarity, customName, flavor } = params;
  const slot = params.slot ?? pick(ALL_SLOTS);
  const cls = CLASSES[classId];
  const mult = RARITY_MULT[rarity];
  const ilvl = Math.max(1, Math.round(level * (0.9 + mult * 0.25)));

  const budget = Math.max(2, Math.round((level * 2.4 + 3) * mult));
  const stats: ItemStats = {};

  const primary = cls.primaryStat;
  const primaryAmt = Math.max(1, Math.round(budget * (slot === 'weapon' ? 0.8 : 0.55)));
  stats[primary] = primaryAmt;

  const staAmt = Math.max(1, Math.round(budget * (slot === 'chest' ? 0.65 : 0.4)));
  stats.sta = staAmt;

  if (slot === 'helm' || slot === 'chest' || slot === 'gloves' || slot === 'boots') {
    const armorBase = classId === 'warrior' ? 14 : classId === 'rogue' ? 9 : 5;
    const slotWeight = slot === 'chest' ? 1.5 : slot === 'helm' ? 1.1 : 0.85;
    stats.armor = Math.round((level * armorBase + 10) * mult * slotWeight);
  }

  if (rarity === 'uncommon' || rarity === 'rare' || rarity === 'epic' || rarity === 'legendary') {
    const secondaryRoll = Math.random();
    if (secondaryRoll < 0.55 || slot === 'weapon' || slot === 'ring') {
      stats.crit = Number((Math.max(0.8, (level * 0.18 + 0.8) * mult)).toFixed(1));
    }
    if (secondaryRoll >= 0.35 || slot === 'trinket' || slot === 'gloves' || slot === 'boots') {
      stats.haste = Number((Math.max(0.8, (level * 0.18 + 0.7) * mult)).toFixed(1));
    }
  }

  const prefix = pick(PREFIXES[rarity]);
  const noun = pick(SLOT_NOUNS[slot][classId]);
  const suffix =
    rarity === 'uncommon' || rarity === 'rare' || rarity === 'epic'
      ? ` ${pick(SUFFIXES[classId])}`
      : '';
  const name = customName ?? `${prefix} ${noun}${suffix}`;

  const value = Math.round((18 + level * 26) * mult * mult);

  return {
    id: nextItemId(),
    name,
    slot,
    rarity,
    itemLevel: ilvl,
    stats,
    value,
    flavor,
    icon: SLOT_ICONS[slot],
  };
}

export function generateJunkItem(level: number): Item {
  return {
    id: nextItemId(),
    name: pick(JUNK_NAMES),
    slot: 'junk',
    rarity: 'poor',
    itemLevel: level,
    stats: {},
    value: Math.round(12 + level * 14 + Math.random() * 12),
    flavor: 'A vendor in Goldshire might give you a few coppers for this.',
    icon: SLOT_ICONS.junk,
  };
}

export function rollEnemyLoot(params: {
  enemyLevel: number;
  isBoss: boolean;
  classId: ClassId;
  signatureName?: string;
  signatureSlot?: EquipSlot;
  signatureFlavor?: string;
}): Item | null {
  const { enemyLevel, isBoss, classId, signatureName, signatureSlot, signatureFlavor } = params;

  if (isBoss) {
    const roll = Math.random();
    const rarity: Rarity =
      enemyLevel >= 20 && roll < 0.38
        ? 'legendary'
        : roll < 0.45
          ? 'epic'
          : 'rare';
    return generateEquipmentItem({
      level: enemyLevel + 1,
      classId,
      rarity,
      slot: signatureSlot,
      customName: signatureName,
      flavor: signatureFlavor,
    });
  }

  const dropChance = 0.44;
  if (Math.random() > dropChance) return null;

  const r = Math.random();
  if (r < 0.42) {
    return generateJunkItem(enemyLevel);
  }
  if (r < 0.72) {
    return generateEquipmentItem({ level: enemyLevel, classId, rarity: 'common' });
  }
  if (r < 0.92) {
    return generateEquipmentItem({ level: enemyLevel, classId, rarity: 'uncommon' });
  }
  if (r < 0.99) {
    return generateEquipmentItem({ level: enemyLevel + 1, classId, rarity: 'rare' });
  }
  return generateEquipmentItem({ level: enemyLevel + 2, classId, rarity: 'epic' });
}

export function createStarterEquipment(classId: ClassId): Partial<Record<EquipSlot, Item>> {
  const starterWeapons: Record<ClassId, string> = {
    warrior: 'Worn Broadsword',
    mage: 'Apprentice Ash Staff',
    rogue: 'Battered Stiletto',
    priest: 'Novice Birch Mace',
  };
  return {
    weapon: generateEquipmentItem({
      level: 1,
      classId,
      rarity: 'common',
      slot: 'weapon',
      customName: starterWeapons[classId],
      flavor: 'Standard issue from the Northshire armory.',
    }),
    chest: generateEquipmentItem({
      level: 1,
      classId,
      rarity: 'common',
      slot: 'chest',
      customName: 'Recruit’s Tunic',
    }),
  };
}

export function getItemScore(item: Item, classId: ClassId): number {
  if (item.slot === 'junk') return 0;
  const primary = CLASSES[classId].primaryStat;
  const s = item.stats;
  return Math.round(
    (s[primary] ?? 0) * 4.5 +
      (s.sta ?? 0) * 2.2 +
      (s.crit ?? 0) * 5.0 +
      (s.haste ?? 0) * 4.5 +
      (s.armor ?? 0) * 0.08 +
      item.itemLevel * 1.5
  );
}

export function formatCurrency(totalCopper: number): { gold: number; silver: number; copper: number } {
  const safe = Math.max(0, Math.floor(totalCopper));
  const gold = Math.floor(safe / 10000);
  const silver = Math.floor((safe % 10000) / 100);
  const copper = safe % 100;
  return { gold, silver, copper };
}

export function formatCurrencyText(totalCopper: number): string {
  const { gold, silver, copper } = formatCurrency(totalCopper);
  const parts: string[] = [];
  if (gold > 0) parts.push(`${gold}g`);
  if (silver > 0 || gold > 0) parts.push(`${silver}s`);
  parts.push(`${copper}c`);
  return parts.join(' ');
}
