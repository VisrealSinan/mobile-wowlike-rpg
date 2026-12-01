import React, { useState } from 'react';
import { CLASSES } from '../game/classes';
import {
  formatCurrencyText,
  getItemScore,
  RARITY_COLORS,
  RARITY_LABELS,
  SLOT_ICONS,
  SLOT_LABELS,
} from '../game/loot';
import { getAvailableTalentPoints } from '../game/stats';
import { DerivedStats, EquipSlot, Item, PlayerState } from '../game/types';
import { QUESTS, ZONES } from '../game/zones';

const EQUIP_SLOTS: EquipSlot[] = ['weapon', 'helm', 'chest', 'gloves', 'boots', 'ring', 'trinket'];

/* ===================== QUESTS PANEL ===================== */

interface QuestsPanelProps {
  player: PlayerState;
  onAcceptQuest: (questId: string) => void;
  onTurnInQuest: (questId: string) => void;
  onSummonBoss: () => void;
}

export const QuestsPanel: React.FC<QuestsPanelProps> = ({
  player,
  onAcceptQuest,
  onTurnInQuest,
  onSummonBoss,
}) => {
  const activeList = QUESTS.filter((q) => q.id in player.activeQuests);
  const availableList = QUESTS.filter(
    (q) =>
      !(q.id in player.activeQuests) &&
      !player.completedQuestIds.includes(q.id) &&
      player.level >= q.minLevel - 1
  );
  const completedCount = player.completedQuestIds.length;

  return (
    <div className="panel-scroll">
      <div className="panel-header-row">
        <h3>Quest Log</h3>
        <span className="panel-pill">
          {completedCount}/{QUESTS.length} Completed
        </span>
      </div>

      {activeList.length > 0 && (
        <div className="panel-section">
          <div className="section-label">Active Quests</div>
          {activeList.map((q) => {
            const prog = player.activeQuests[q.id] ?? 0;
            const ready = prog >= q.requiredCount;
            const pct = Math.min(100, (prog / q.requiredCount) * 100);
            return (
              <div key={q.id} className={`wow-card quest-card ${ready ? 'ready' : ''}`}>
                <div className="quest-top">
                  <span className={`quest-mark ${ready ? 'turnin' : 'active'}`}>
                    {ready ? '?' : '!'}
                  </span>
                  <div className="quest-info">
                    <div className="quest-title">{q.title}</div>
                    <div className="quest-giver">From {q.giver}</div>
                  </div>
                  <span className="quest-count">
                    {prog}/{q.requiredCount}
                  </span>
                </div>
                <p className="quest-desc">{q.description}</p>
                <div className="quest-progress-bar">
                  <div className="quest-progress-fill" style={{ width: `${pct}%` }} />
                </div>
                <div className="quest-footer">
                  <div className="quest-rewards">
                    <span className="reward-xp">+{q.xpReward} XP</span>
                    <span className="reward-gold">{formatCurrencyText(q.copperReward)}</span>
                    {q.itemRewardRarity && (
                      <span style={{ color: RARITY_COLORS[q.itemRewardRarity], fontWeight: 700 }}>
                        [{q.itemRewardName ?? RARITY_LABELS[q.itemRewardRarity]}]
                      </span>
                    )}
                  </div>
                  {ready ? (
                    <button
                      type="button"
                      className="btn-gold btn-sm"
                      onClick={() => onTurnInQuest(q.id)}
                    >
                      Turn In
                    </button>
                  ) : q.objectiveType === 'boss' && q.zoneId === player.currentZoneId ? (
                    <button type="button" className="btn-danger btn-sm" onClick={onSummonBoss}>
                      Summon Boss
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="panel-section">
        <div className="section-label">Available Quests</div>
        {availableList.length === 0 ? (
          <div className="empty-state">
            No new quests at your level right now. Keep adventuring or travel to a new zone!
          </div>
        ) : (
          availableList.map((q) => (
            <div key={q.id} className="wow-card quest-card">
              <div className="quest-top">
                <span className="quest-mark available">!</span>
                <div className="quest-info">
                  <div className="quest-title">{q.title}</div>
                  <div className="quest-giver">
                    {q.giver} · Req Lv {q.minLevel}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-gold btn-sm"
                  onClick={() => onAcceptQuest(q.id)}
                >
                  Accept
                </button>
              </div>
              <p className="quest-desc">{q.description}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

/* ===================== CHARACTER & BAG PANEL ===================== */

interface CharacterPanelProps {
  player: PlayerState;
  stats: DerivedStats;
  onEquip: (itemId: string) => void;
  onSellItem: (itemId: string) => void;
  onSellAllJunk: () => void;
  onToggleAutoSell: () => void;
}

export const CharacterPanel: React.FC<CharacterPanelProps> = ({
  player,
  stats,
  onEquip,
  onSellItem,
  onSellAllJunk,
  onToggleAutoSell,
}) => {
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const cls = CLASSES[player.classId];
  const junkCount = player.bag.filter((i) => i.slot === 'junk').length;

  const isUpgrade = (item: Item): boolean => {
    if (item.slot === 'junk') return false;
    const eq = player.equipment[item.slot];
    if (!eq) return true;
    return getItemScore(item, player.classId) > getItemScore(eq, player.classId);
  };

  return (
    <div className="panel-scroll">
      <div className="panel-header-row">
        <div>
          <h3 style={{ color: cls.color }}>
            {player.name} <span className="sub-lvl">Lv {player.level} {cls.name}</span>
          </h3>
        </div>
        <span className="gs-pill">GS {stats.gearScore}</span>
      </div>

      {/* Stats Compact Grid */}
      <div className="stats-grid">
        <div className="stat-box">
          <span>STR</span>
          <strong>{stats.str}</strong>
        </div>
        <div className="stat-box">
          <span>AGI</span>
          <strong>{stats.agi}</strong>
        </div>
        <div className="stat-box">
          <span>INT</span>
          <strong>{stats.int}</strong>
        </div>
        <div className="stat-box">
          <span>STA</span>
          <strong>{stats.sta}</strong>
        </div>
        <div className="stat-box">
          <span>CRIT</span>
          <strong>{stats.critChance}%</strong>
        </div>
        <div className="stat-box">
          <span>HASTE</span>
          <strong>{stats.hastePct}%</strong>
        </div>
        <div className="stat-box">
          <span>ARMOR</span>
          <strong>{Math.round(stats.armorMitigation * 100)}%</strong>
        </div>
        <div className="stat-box">
          <span>GOLD</span>
          <strong className="gold-text">{formatCurrencyText(player.copper)}</strong>
        </div>
      </div>

      {/* Equipment Paperdoll */}
      <div className="section-label">Equipped Gear</div>
      <div className="equip-grid">
        {EQUIP_SLOTS.map((slot) => {
          const item = player.equipment[slot];
          return (
            <button
              key={slot}
              type="button"
              className="equip-slot-card"
              style={{
                borderColor: item ? RARITY_COLORS[item.rarity] : undefined,
              }}
              onClick={() => item && setSelectedItem(item)}
            >
              <span className="slot-icon">{SLOT_ICONS[slot]}</span>
              <div className="slot-meta">
                <div className="slot-name">{SLOT_LABELS[slot]}</div>
                <div
                  className="slot-item-name"
                  style={{ color: item ? RARITY_COLORS[item.rarity] : '#64748b' }}
                >
                  {item ? item.name : 'Empty'}
                </div>
              </div>
              {item && <span className="slot-ilvl">i{item.itemLevel}</span>}
            </button>
          );
        })}
      </div>

      {/* Selected Item Tooltip Card */}
      {selectedItem && (
        <div
          className="wow-card item-tooltip-card"
          style={{ borderColor: RARITY_COLORS[selectedItem.rarity] }}
        >
          <div className="tooltip-head">
            <div>
              <div
                className="tooltip-name"
                style={{ color: RARITY_COLORS[selectedItem.rarity] }}
              >
                {selectedItem.icon} {selectedItem.name}
              </div>
              <div className="tooltip-sub">
                {RARITY_LABELS[selectedItem.rarity]}{' '}
                {selectedItem.slot === 'junk' ? 'Junk' : SLOT_LABELS[selectedItem.slot]} · Item
                Level {selectedItem.itemLevel}
              </div>
            </div>
            <button
              type="button"
              className="btn-ghost-close"
              onClick={() => setSelectedItem(null)}
            >
              ✕
            </button>
          </div>
          <div className="tooltip-stats">
            {selectedItem.stats.str && <span>+{selectedItem.stats.str} Strength</span>}
            {selectedItem.stats.agi && <span>+{selectedItem.stats.agi} Agility</span>}
            {selectedItem.stats.int && <span>+{selectedItem.stats.int} Intellect</span>}
            {selectedItem.stats.sta && <span>+{selectedItem.stats.sta} Stamina</span>}
            {selectedItem.stats.armor && <span>{selectedItem.stats.armor} Armor</span>}
            {selectedItem.stats.crit && <span>+{selectedItem.stats.crit}% Crit</span>}
            {selectedItem.stats.haste && <span>+{selectedItem.stats.haste}% Haste</span>}
          </div>
          {selectedItem.flavor && <div className="tooltip-flavor">{selectedItem.flavor}</div>}
          <div className="tooltip-actions">
            <span className="gold-text">Sell: {formatCurrencyText(selectedItem.value)}</span>
            {player.bag.some((b) => b.id === selectedItem.id) && (
              <div className="tooltip-btns">
                {selectedItem.slot !== 'junk' && (
                  <button
                    type="button"
                    className="btn-gold btn-sm"
                    onClick={() => {
                      onEquip(selectedItem.id);
                      setSelectedItem(null);
                    }}
                  >
                    Equip
                  </button>
                )}
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    onSellItem(selectedItem.id);
                    setSelectedItem(null);
                  }}
                >
                  Sell
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Backpack */}
      <div className="bag-header-row">
        <div className="section-label">Backpack ({player.bag.length}/24)</div>
        <div className="bag-controls">
          <button
            type="button"
            className={`btn-secondary btn-xs ${player.autoSellJunk ? 'active-chip' : ''}`}
            onClick={onToggleAutoSell}
          >
            Auto-Sell Gray: {player.autoSellJunk ? 'ON' : 'OFF'}
          </button>
          {junkCount > 0 && (
            <button type="button" className="btn-gold btn-xs" onClick={onSellAllJunk}>
              Sell Junk ({junkCount})
            </button>
          )}
        </div>
      </div>

      {player.bag.length === 0 ? (
        <div className="empty-state">Your backpack is empty. Slay monsters for shiny loot!</div>
      ) : (
        <div className="bag-grid">
          {player.bag.map((item) => {
            const upgrade = isUpgrade(item);
            return (
              <button
                key={item.id}
                type="button"
                className={`bag-item-tile ${selectedItem?.id === item.id ? 'selected' : ''}`}
                style={{ borderColor: RARITY_COLORS[item.rarity] }}
                onClick={() => setSelectedItem(item)}
              >
                <span className="bag-item-icon">{item.icon}</span>
                <span className="bag-item-ilvl">i{item.itemLevel}</span>
                {upgrade && <span className="upgrade-arrow">▲</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ===================== TALENTS PANEL ===================== */

interface TalentsPanelProps {
  player: PlayerState;
  onLearnTalent: (talentId: string) => void;
  onRespecTalents: () => void;
}

export const TalentsPanel: React.FC<TalentsPanelProps> = ({
  player,
  onLearnTalent,
  onRespecTalents,
}) => {
  const cls = CLASSES[player.classId];
  const available = getAvailableTalentPoints(player);
  const spent = Object.values(player.talents).reduce((s, v) => s + v, 0);
  const respecCost = 200;

  return (
    <div className="panel-scroll">
      <div className="panel-header-row">
        <div>
          <h3>{cls.name} Talents</h3>
          <div className="panel-sub">Earn 1 Talent Point every level (starting Lv 2)</div>
        </div>
        <span className={`panel-pill ${available > 0 ? 'highlight' : ''}`}>
          {available} Unspent
        </span>
      </div>

      {[1, 2, 3].map((tier) => {
        const tierRequiredSpent = (tier - 1) * 3;
        const unlocked = spent >= tierRequiredSpent;
        const talents = cls.talents.filter((t) => t.tier === tier);

        return (
          <div key={tier} className="talent-tier-block">
            <div className="section-label">
              Tier {tier} {!unlocked && `(Requires ${tierRequiredSpent} pts spent)`}
            </div>
            <div className="talent-grid">
              {talents.map((tal) => {
                const rank = player.talents[tal.id] ?? 0;
                const maxed = rank >= tal.maxRank;
                const canLearn = unlocked && available > 0 && !maxed;
                return (
                  <button
                    key={tal.id}
                    type="button"
                    className={`wow-card talent-card ${maxed ? 'maxed' : ''} ${
                      !unlocked ? 'locked' : ''
                    }`}
                    disabled={!canLearn}
                    onClick={() => onLearnTalent(tal.id)}
                  >
                    <div className="talent-top">
                      <span className="talent-icon">{tal.icon}</span>
                      <span className="talent-rank">
                        {rank}/{tal.maxRank}
                      </span>
                    </div>
                    <div className="talent-name">{tal.name}</div>
                    <div className="talent-desc">{tal.description(Math.max(1, rank))}</div>
                    {canLearn && <span className="talent-tap-hint">+ Learn</span>}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {spent > 0 && (
        <div className="respec-row">
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={player.copper < respecCost}
            onClick={onRespecTalents}
          >
            Respec Talents ({formatCurrencyText(respecCost)})
          </button>
        </div>
      )}
    </div>
  );
};

/* ===================== WORLD & TAVERN PANEL ===================== */

interface WorldTavernPanelProps {
  player: PlayerState;
  onTravel: (zoneId: string) => void;
  onBuyPotion: () => void;
  onBuyMysteryCrate: () => void;
  onRestAtInn: () => void;
  onResetCharacter: () => void;
}

export const WorldTavernPanel: React.FC<WorldTavernPanelProps> = ({
  player,
  onTravel,
  onBuyPotion,
  onBuyMysteryCrate,
  onRestAtInn,
  onResetCharacter,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const potionCost = 120;
  const crateCost = Math.round(450 + player.level * 220);
  const innCost = Math.round(180 + player.level * 45);

  return (
    <div className="panel-scroll">
      <div className="panel-header-row">
        <h3>World Map &amp; Goldshire Inn</h3>
        <span className="gold-text">{formatCurrencyText(player.copper)}</span>
      </div>

      {/* Tavern Services */}
      <div className="section-label">Innkeeper &amp; Goblin Merchant</div>
      <div className="tavern-grid">
        <div className="wow-card tavern-card">
          <div className="tavern-title">🧪 Healing Potion</div>
          <div className="tavern-desc">Restores 48% HP instantly in combat. ({player.potions}/20)</div>
          <button
            type="button"
            className="btn-gold btn-sm"
            disabled={player.copper < potionCost || player.potions >= 20}
            onClick={onBuyPotion}
          >
            Buy ({formatCurrencyText(potionCost)})
          </button>
        </div>

        <div className="wow-card tavern-card">
          <div className="tavern-title">🎁 Lockbox of Fortune</div>
          <div className="tavern-desc">Guaranteed Uncommon, Rare, or Epic gear for your level!</div>
          <button
            type="button"
            className="btn-gold btn-sm"
            disabled={player.copper < crateCost || player.bag.length >= 24}
            onClick={onBuyMysteryCrate}
          >
            Open ({formatCurrencyText(crateCost)})
          </button>
        </div>

        <div className="wow-card tavern-card full-span">
          <div className="tavern-row">
            <div>
              <div className="tavern-title">🍺 Rest at the Lion’s Pride Inn</div>
              <div className="tavern-desc">
                Full HP/Mana + grants Rested XP (2x XP from kills!). Current Rested:{' '}
                <strong>{player.restedXp} XP</strong>
              </div>
            </div>
            <button
              type="button"
              className="btn-gold btn-sm"
              disabled={player.copper < innCost}
              onClick={onRestAtInn}
            >
              Rest ({formatCurrencyText(innCost)})
            </button>
          </div>
        </div>
      </div>

      {/* World Zones */}
      <div className="section-label">Azerothian Realms</div>
      <div className="zones-list">
        {ZONES.map((zone, idx) => {
          const isCurrent = zone.id === player.currentZoneId;
          const prevZone = idx > 0 ? ZONES[idx - 1] : null;
          const unlocked =
            idx === 0 ||
            player.level >= zone.minLevel - 1 ||
            (prevZone ? player.defeatedBossIds.includes(prevZone.boss.id) : false);
          const bossCleared = player.defeatedBossIds.includes(zone.boss.id);

          return (
            <div
              key={zone.id}
              className={`wow-card zone-card ${isCurrent ? 'current' : ''} ${
                !unlocked ? 'locked' : ''
              }`}
            >
              <div className="zone-top">
                <div>
                  <div className="zone-name">
                    {zone.name}{' '}
                    <span className="zone-lvl">
                      Lv {zone.minLevel}–{zone.maxLevel}
                    </span>
                  </div>
                  <div className="zone-sub">{zone.subtitle}</div>
                </div>
                {isCurrent ? (
                  <span className="panel-pill highlight">Here</span>
                ) : (
                  <button
                    type="button"
                    className="btn-gold btn-sm"
                    disabled={!unlocked}
                    onClick={() => onTravel(zone.id)}
                  >
                    {unlocked ? 'Travel' : `Lv ${zone.minLevel - 1}+`}
                  </button>
                )}
              </div>
              <p className="zone-desc">{zone.description}</p>
              <div className="zone-boss-line">
                <span>
                  Boss: <strong>{zone.boss.name}</strong>
                </span>
                <span className={bossCleared ? 'boss-cleared' : 'boss-pending'}>
                  {bossCleared ? '🏆 Defeated' : '💀 Alive'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* New Hero / Reset */}
      <div className="reset-zone">
        {!confirmReset ? (
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setConfirmReset(true)}
          >
            Create New Hero / Switch Class
          </button>
        ) : (
          <div className="reset-confirm-row">
            <span>Erase current save and pick a new class?</span>
            <button type="button" className="btn-danger btn-sm" onClick={onResetCharacter}>
              Confirm Reset
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => setConfirmReset(false)}
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
