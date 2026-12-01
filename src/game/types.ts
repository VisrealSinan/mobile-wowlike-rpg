export type ClassId = 'warrior' | 'mage' | 'rogue' | 'priest';

export type ResourceType = 'rage' | 'mana' | 'energy';

export type Rarity = 'poor' | 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type EquipSlot =
  | 'weapon'
  | 'helm'
  | 'chest'
  | 'gloves'
  | 'boots'
  | 'ring'
  | 'trinket';

export type StatKey = 'str' | 'agi' | 'int' | 'sta' | 'crit' | 'haste' | 'armor';

export interface ItemStats {
  str?: number;
  agi?: number;
  int?: number;
  sta?: number;
  crit?: number; // percentage points, e.g. 2.5
  haste?: number; // percentage points
  armor?: number;
}

export interface Item {
  id: string;
  name: string;
  slot: EquipSlot | 'junk';
  rarity: Rarity;
  itemLevel: number;
  stats: ItemStats;
  value: number; // gold value in copper (100c = 1s, 10000c = 1g)
  flavor?: string;
  icon: string;
}

export type AbilityEffectType =
  | 'damage'
  | 'dot'
  | 'heal'
  | 'shield'
  | 'buff'
  | 'interrupt'
  | 'finisher'
  | 'execute';

export interface AbilityDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  cost: number; // positive = spends resource; negative = generates resource
  cooldown: number; // seconds
  castTime: number; // seconds (0 = instant)
  effectType: AbilityEffectType;
  powerScale: number; // multiplier on Attack Power / Spell Power
  baseValue: number;
  dotDuration?: number;
  dotTicks?: number;
  buffId?: string;
  buffDuration?: number;
  comboGain?: number;
  requiresCombo?: boolean;
  procTrigger?: string;
  procConsume?: string;
  school: 'physical' | 'fire' | 'frost' | 'arcane' | 'shadow' | 'holy' | 'poison';
  color: string;
}

export interface TalentDef {
  id: string;
  name: string;
  icon: string;
  tier: 1 | 2 | 3;
  maxRank: number;
  description: (rank: number) => string;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  title: string;
  color: string;
  accent: string;
  resourceType: ResourceType;
  primaryStat: 'str' | 'agi' | 'int';
  lore: string;
  baseHp: number;
  hpPerLevel: number;
  baseResource: number;
  resourcePerLevel: number;
  attackSpeed: number; // seconds between auto-attacks
  abilities: AbilityDef[];
  talents: TalentDef[];
}

export type EnemyVisualKind =
  | 'kobold'
  | 'wolf'
  | 'bandit'
  | 'gnoll_boss'
  | 'golem'
  | 'elemental'
  | 'pirate_boss'
  | 'skeleton'
  | 'worgen'
  | 'spider'
  | 'abomination_boss'
  | 'panther'
  | 'troll'
  | 'shredder'
  | 'tiger_boss'
  | 'hound'
  | 'firelord'
  | 'ragnaros_boss';

export interface EnemySpellDef {
  name: string;
  castTime: number; // seconds
  damageMult: number;
  cooldown: number;
  color: string;
  interruptible: boolean;
}

export interface EnemyDef {
  id: string;
  name: string;
  title?: string;
  levelMin: number;
  levelMax: number;
  hpMult: number;
  dmgMult: number;
  attackSpeed: number;
  xpMult: number;
  goldMult: number;
  isBoss?: boolean;
  visual: EnemyVisualKind;
  battleCry?: string;
  spell?: EnemySpellDef;
  questDropItem?: string;
  signatureLootName?: string;
  signatureLootSlot?: EquipSlot;
  signatureLootFlavor?: string;
}

export interface ZoneDef {
  id: string;
  name: string;
  subtitle: string;
  minLevel: number;
  maxLevel: number;
  theme: 'forest' | 'plains' | 'haunted' | 'jungle' | 'volcano';
  description: string;
  enemies: EnemyDef[];
  boss: EnemyDef;
}

export interface QuestDef {
  id: string;
  zoneId: string;
  title: string;
  giver: string;
  description: string;
  objectiveType: 'kill' | 'collect' | 'boss';
  targetEnemyId: string;
  targetName: string;
  requiredCount: number;
  minLevel: number;
  xpReward: number;
  copperReward: number;
  itemRewardRarity?: Rarity;
  itemRewardSlot?: EquipSlot;
  itemRewardName?: string;
}

export interface ActiveBuff {
  id: string;
  name: string;
  icon: string;
  remaining: number;
  duration: number;
  color: string;
  shieldAmount?: number;
  stacks?: number;
}

export interface ActiveDot {
  id: string;
  name: string;
  school: AbilityDef['school'];
  damagePerTick: number;
  remaining: number;
  tickInterval: number;
  nextTickIn: number;
  color: string;
}

export interface ActiveEnemy {
  def: EnemyDef;
  level: number;
  hp: number;
  maxHp: number;
  attackTimer: number;
  attackSpeed: number;
  spellCooldown: number;
  casting: {
    name: string;
    progress: number;
    duration: number;
    damageMult: number;
    color: string;
    interruptible: boolean;
  } | null;
  dots: ActiveDot[];
  slowedRemaining: number;
  stunnedRemaining: number;
  hitFlash: number;
}

export interface ActiveCast {
  abilityId: string;
  name: string;
  progress: number;
  duration: number;
  color: string;
}

export interface FloatingText {
  id: number;
  text: string;
  x: number; // normalized 0..1 on canvas
  y: number;
  vy: number;
  color: string;
  scale: number;
  age: number;
  maxAge: number;
  isCrit?: boolean;
}

export interface VisualEffect {
  id: number;
  kind: 'projectile' | 'slash' | 'nova' | 'heal' | 'shield' | 'levelup' | 'boss_blast' | 'loot';
  color: string;
  age: number;
  duration: number;
  fromPlayer: boolean;
}

export interface CombatLogEntry {
  id: number;
  text: string;
  kind: 'damage' | 'crit' | 'heal' | 'loot' | 'quest' | 'system' | 'enemy';
  timestamp: number;
}

export interface PlayerState {
  name: string;
  classId: ClassId;
  level: number;
  xp: number;
  xpToNext: number;
  restedXp: number;
  copper: number;
  hp: number;
  resource: number;
  comboPoints: number;
  potions: number;
  equipment: Partial<Record<EquipSlot, Item>>;
  bag: Item[];
  talents: Record<string, number>;
  currentZoneId: string;
  defeatedBossIds: string[];
  activeQuests: Record<string, number>; // questId -> progress
  completedQuestIds: string[];
  totalKills: number;
  autoCombat: boolean;
  autoSellJunk: boolean;
  soundEnabled: boolean;
  lastSavedAt: number;
}

export interface DerivedStats {
  str: number;
  agi: number;
  int: number;
  sta: number;
  armor: number;
  maxHp: number;
  maxResource: number;
  attackPower: number;
  spellPower: number;
  critChance: number; // 0..100
  hastePct: number; // 0..100
  armorMitigation: number; // 0..0.65
  gearScore: number;
}

export interface OfflineSummary {
  elapsedSeconds: number;
  kills: number;
  xpGained: number;
  restedGained: number;
  copperGained: number;
  itemsFound: Item[];
}
