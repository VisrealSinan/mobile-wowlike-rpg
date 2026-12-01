import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Briefcase,
  Compass,
  ScrollText,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ActionBar } from './components/ActionBar';
import { BattleCanvas } from './components/BattleCanvas';
import { CharacterCreate } from './components/CharacterCreate';
import {
  CharacterPanel,
  QuestsPanel,
  TalentsPanel,
  WorldTavernPanel,
} from './components/GamePanels';
import { StealthOverlay } from './components/StealthOverlay';
import { playSfx } from './game/audio';
import { CLASSES } from './game/classes';
import { CombatSnapshot, GameEngine } from './game/engine';
import {
  formatCurrencyText,
  generateEquipmentItem,
  getItemScore,
  RARITY_COLORS,
} from './game/loot';
import { getAvailableTalentPoints } from './game/stats';
import {
  applyOfflineProgress,
  clearSave,
  createNewPlayer,
  loadPlayer,
  savePlayer,
} from './game/storage';
import { ClassId, OfflineSummary, PlayerState } from './game/types';
import { getZoneById, QUESTS } from './game/zones';

type TabId = 'battle' | 'quests' | 'character' | 'talents' | 'world';

export const App: React.FC = () => {
  const [hasHero, setHasHero] = useState<boolean>(false);
  const [snapshot, setSnapshot] = useState<CombatSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('battle');
  const [stealthMode, setStealthMode] = useState<boolean>(false);
  const [offlineSummary, setOfflineSummary] = useState<OfflineSummary | null>(null);

  const engineRef = useRef<GameEngine | null>(null);
  const stealthRef = useRef<boolean>(false);
  stealthRef.current = stealthMode;

  const syncSnapshot = useCallback(() => {
    const eng = engineRef.current;
    if (eng) {
      setSnapshot(eng.getSnapshot());
    }
  }, []);

  const bootEngine = useCallback(
    (player: PlayerState) => {
      const eng = new GameEngine(player, () => {
        setSnapshot(eng.getSnapshot());
      });
      engineRef.current = eng;
      setSnapshot(eng.getSnapshot());
      setHasHero(true);
    },
    []
  );

  // Load saved hero on mount
  useEffect(() => {
    const loaded = loadPlayer();
    if (loaded) {
      const { updated, summary } = applyOfflineProgress(loaded);
      savePlayer(updated);
      bootEngine(updated);
      if (summary) {
        setOfflineSummary(summary);
      }
    }
  }, [bootEngine]);

  // Core 60fps simulation loop + throttled React HUD updates + autosave
  useEffect(() => {
    if (!hasHero) return;
    let rafId = 0;
    let lastTime = performance.now();
    let hudAccum = 0;
    let saveAccum = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.15, (now - lastTime) / 1000);
      lastTime = now;

      const eng = engineRef.current;
      if (eng) {
        // In stealth mode, only tick if Auto-Combat is enabled (silent background farming!)
        if (!stealthRef.current || eng.player.autoCombat) {
          eng.tick(dt);
        }
        hudAccum += dt;
        saveAccum += dt;

        if (hudAccum >= 0.065) {
          hudAccum = 0;
          setSnapshot(eng.getSnapshot());
        }
        if (saveAccum >= 8) {
          saveAccum = 0;
          savePlayer(eng.player);
        }
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    const handleBeforeUnload = () => {
      if (engineRef.current) savePlayer(engineRef.current.player);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleBeforeUnload);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleBeforeUnload);
    };
  }, [hasHero]);

  // Keyboard hotkeys (1-5 spells, Q potion, A auto-combat, Escape/B Boss Key)
  useEffect(() => {
    if (!hasHero) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape' || e.key.toLowerCase() === 'b') {
        setStealthMode((s) => !s);
        return;
      }
      if (stealthRef.current) return;
      const eng = engineRef.current;
      if (!eng) return;

      const cls = CLASSES[eng.player.classId];
      if (e.key >= '1' && e.key <= '5') {
        const ab = cls.abilities[Number(e.key) - 1];
        if (ab) eng.castAbility(ab.id);
      } else if (e.key.toLowerCase() === 'q') {
        eng.useHealthPotion();
      } else if (e.key.toLowerCase() === 'a') {
        eng.player.autoCombat = !eng.player.autoCombat;
        savePlayer(eng.player);
        syncSnapshot();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasHero, syncSnapshot]);

  const handleCreateHero = (name: string, classId: ClassId) => {
    const hero = createNewPlayer(name, classId);
    savePlayer(hero);
    bootEngine(hero);
  };

  const handleCast = (abilityId: string) => {
    engineRef.current?.castAbility(abilityId);
  };

  const handleTapEnemy = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const filler = CLASSES[eng.player.classId].abilities[0];
    if (filler) eng.castAbility(filler.id);
  };

  const handleUsePotion = () => {
    engineRef.current?.useHealthPotion();
  };

  const handleToggleAuto = () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.player.autoCombat = !eng.player.autoCombat;
    savePlayer(eng.player);
    syncSnapshot();
  };

  const handleToggleSound = () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.player.soundEnabled = !eng.player.soundEnabled;
    if (eng.player.soundEnabled) playSfx('coin', true);
    savePlayer(eng.player);
    syncSnapshot();
  };

  const handleSummonBoss = () => {
    engineRef.current?.summonBoss();
    setActiveTab('battle');
  };

  const handleEquip = (itemId: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const idx = eng.player.bag.findIndex((i) => i.id === itemId);
    if (idx < 0) return;
    const item = eng.player.bag[idx];
    if (item.slot === 'junk') return;

    const prev = eng.player.equipment[item.slot];
    eng.player.equipment = { ...eng.player.equipment, [item.slot]: item };
    const nextBag = [...eng.player.bag];
    nextBag.splice(idx, 1);
    if (prev) nextBag.push(prev);
    eng.player.bag = nextBag;
    eng.recalcStats();
    if (eng.lastLootBanner?.item.id === item.id) {
      eng.lastLootBanner = null;
    }
    eng.log(`Equipped [${item.name}]!`, 'loot');
    playSfx('loot', eng.player.soundEnabled);
    savePlayer(eng.player);
    syncSnapshot();
  };

  const handleSellItem = (itemId: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const idx = eng.player.bag.findIndex((i) => i.id === itemId);
    if (idx < 0) return;
    const item = eng.player.bag[idx];
    eng.player.bag.splice(idx, 1);
    eng.player.copper += item.value;
    eng.log(`Sold ${item.name} for ${formatCurrencyText(item.value)}.`, 'loot');
    playSfx('coin', eng.player.soundEnabled);
    savePlayer(eng.player);
    syncSnapshot();
  };

  const handleSellAllJunk = () => {
    const eng = engineRef.current;
    if (!eng) return;
    let earned = 0;
    let count = 0;
    eng.player.bag = eng.player.bag.filter((item) => {
      if (item.slot === 'junk') {
        earned += item.value;
        count += 1;
        return false;
      }
      return true;
    });
    if (count > 0) {
      eng.player.copper += earned;
      eng.log(`Sold ${count} gray junk items for ${formatCurrencyText(earned)}.`, 'loot');
      playSfx('coin', eng.player.soundEnabled);
      savePlayer(eng.player);
      syncSnapshot();
    }
  };

  const handleToggleAutoSell = () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.player.autoSellJunk = !eng.player.autoSellJunk;
    savePlayer(eng.player);
    syncSnapshot();
  };

  const handleAcceptQuest = (questId: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    if (questId in eng.player.activeQuests || eng.player.completedQuestIds.includes(questId)) return;
    eng.player.activeQuests = { ...eng.player.activeQuests, [questId]: 0 };
    const q = QUESTS.find((item) => item.id === questId);
    if (q) eng.log(`Accepted Quest: ${q.title}`, 'quest');
    playSfx('quest', eng.player.soundEnabled);
    savePlayer(eng.player);
    syncSnapshot();
  };

  const handleTurnInQuest = (questId: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const q = QUESTS.find((item) => item.id === questId);
    if (!q) return;
    const prog = eng.player.activeQuests[questId] ?? 0;
    if (prog < q.requiredCount) return;

    const nextActive = { ...eng.player.activeQuests };
    delete nextActive[questId];
    eng.player.activeQuests = nextActive;
    eng.player.completedQuestIds = [...eng.player.completedQuestIds, questId];
    eng.player.copper += q.copperReward;

    if (q.itemRewardRarity && eng.player.bag.length < 24) {
      const rewardItem = generateEquipmentItem({
        level: Math.max(eng.player.level, q.minLevel + 1),
        classId: eng.player.classId,
        rarity: q.itemRewardRarity,
        slot: q.itemRewardSlot,
        customName: q.itemRewardName,
        flavor: `Awarded for completing "${q.title}".`,
      });
      eng.player.bag = [...eng.player.bag, rewardItem];
      eng.lastLootBanner = {
        item: rewardItem,
        isUpgrade: true,
        expiresAt: Date.now() + 5000,
      };
    }

    eng.grantXp(q.xpReward);
    eng.log(`Completed "${q.title}"! (+${q.xpReward} XP, ${formatCurrencyText(q.copperReward)})`, 'quest');
    playSfx('quest', eng.player.soundEnabled);
    savePlayer(eng.player);
    syncSnapshot();
  };

  const handleLearnTalent = (talentId: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    if (getAvailableTalentPoints(eng.player) <= 0) return;
    const cls = CLASSES[eng.player.classId];
    const tal = cls.talents.find((t) => t.id === talentId);
    if (!tal) return;
    const cur = eng.player.talents[talentId] ?? 0;
    if (cur >= tal.maxRank) return;

    eng.player.talents = { ...eng.player.talents, [talentId]: cur + 1 };
    eng.recalcStats();
    eng.log(`Learned ${tal.name} (Rank ${cur + 1}/${tal.maxRank}).`, 'quest');
    playSfx('quest', eng.player.soundEnabled);
    savePlayer(eng.player);
    syncSnapshot();
  };

  const handleRespecTalents = () => {
    const eng = engineRef.current;
    if (!eng || eng.player.copper < 200) return;
    eng.player.copper -= 200;
    eng.player.talents = {};
    eng.recalcStats();
    eng.log('Talents reset by the Class Trainer!', 'system');
    playSfx('coin', eng.player.soundEnabled);
    savePlayer(eng.player);
    syncSnapshot();
  };

  const handleTravel = (zoneId: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.travelToZone(zoneId);
    savePlayer(eng.player);
    setActiveTab('battle');
    syncSnapshot();
  };

  const handleBuyPotion = () => {
    const eng = engineRef.current;
    if (!eng || eng.player.copper < 120 || eng.player.potions >= 20) return;
    eng.player.copper -= 120;
    eng.player.potions += 1;
    playSfx('coin', eng.player.soundEnabled);
    savePlayer(eng.player);
    syncSnapshot();
  };

  const handleBuyMysteryCrate = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const cost = Math.round(450 + eng.player.level * 220);
    if (eng.player.copper < cost || eng.player.bag.length >= 24) return;
    eng.player.copper -= cost;
    const roll = Math.random();
    const rarity = roll < 0.14 ? 'epic' : roll < 0.55 ? 'rare' : 'uncommon';
    const item = generateEquipmentItem({
      level: eng.player.level + 1,
      classId: eng.player.classId,
      rarity,
    });
    eng.player.bag = [...eng.player.bag, item];
    const eq = item.slot !== 'junk' ? eng.player.equipment[item.slot] : undefined;
    const isUpgrade =
      item.slot !== 'junk' &&
      (!eq || getItemScore(item, eng.player.classId) > getItemScore(eq, eng.player.classId));
    eng.lastLootBanner = { item, isUpgrade, expiresAt: Date.now() + 5000 };
    eng.log(`Lockbox opened: [${item.name}]!`, 'loot');
    playSfx('loot', eng.player.soundEnabled);
    savePlayer(eng.player);
    syncSnapshot();
  };

  const handleRestAtInn = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const cost = Math.round(180 + eng.player.level * 45);
    if (eng.player.copper < cost) return;
    eng.player.copper -= cost;
    eng.player.hp = eng.stats.maxHp;
    const cls = CLASSES[eng.player.classId];
    if (cls.resourceType === 'mana') eng.player.resource = eng.stats.maxResource;
    const bonusRested = Math.round(eng.player.xpToNext * 0.75);
    eng.player.restedXp = Math.min(eng.player.xpToNext * 2, eng.player.restedXp + bonusRested);
    eng.log(`Rested at Lion's Pride Inn! (+${bonusRested} Rested XP)`, 'heal');
    playSfx('heal', eng.player.soundEnabled);
    savePlayer(eng.player);
    syncSnapshot();
  };

  const handleResetCharacter = () => {
    clearSave();
    engineRef.current = null;
    setSnapshot(null);
    setHasHero(false);
    setActiveTab('battle');
  };

  if (!hasHero || !snapshot) {
    return (
      <div className="phone-viewport">
        <div className="phone-shell">
          <CharacterCreate onCreate={handleCreateHero} />
        </div>
      </div>
    );
  }

  const { player, stats, enemy } = snapshot;
  const cls = CLASSES[player.classId];
  const zone = getZoneById(player.currentZoneId);

  // Badges for bottom nav
  const readyQuestCount = QUESTS.filter(
    (q) => q.id in player.activeQuests && (player.activeQuests[q.id] ?? 0) >= q.requiredCount
  ).length;
  const availableQuestCount = QUESTS.filter(
    (q) =>
      !(q.id in player.activeQuests) &&
      !player.completedQuestIds.includes(q.id) &&
      player.level >= q.minLevel - 1
  ).length;
  const upgradeInBagCount = player.bag.filter((item) => {
    if (item.slot === 'junk') return false;
    const eq = player.equipment[item.slot];
    return !eq || getItemScore(item, player.classId) > getItemScore(eq, player.classId);
  }).length;
  const unspentTalents = getAvailableTalentPoints(player);

  // First active quest for tracker pill
  const trackedQuest = QUESTS.find((q) => q.id in player.activeQuests);
  const trackedProg = trackedQuest ? player.activeQuests[trackedQuest.id] ?? 0 : 0;
  const trackedReady = Boolean(trackedQuest && trackedProg >= trackedQuest.requiredCount);

  const hpPct = Math.max(0, Math.min(100, (player.hp / stats.maxHp) * 100));
  const resPct = Math.max(0, Math.min(100, (player.resource / stats.maxResource) * 100));
  const xpPct = Math.max(0, Math.min(100, (player.xp / player.xpToNext) * 100));
  const enemyHpPct = enemy ? Math.max(0, Math.min(100, (enemy.hp / enemy.maxHp) * 100)) : 0;

  return (
    <div className="phone-viewport">
      <div className="phone-shell">
        {stealthMode && (
          <StealthOverlay
            onExit={() => setStealthMode(false)}
            autoFarming={player.autoCombat}
            onToggleAutoFarm={handleToggleAuto}
            level={player.level}
            kills={player.totalKills}
          />
        )}

        {/* Offline Patrol / Welcome Back Modal */}
        {offlineSummary && (
          <div className="modal-backdrop">
            <div className="wow-card offline-modal">
              <h3>🍺 Welcome Back to Emberfall!</h3>
              <p className="offline-sub">
                While you were working ({Math.floor(offlineSummary.elapsedSeconds / 60)}m away),{' '}
                <strong>{player.name}</strong> patrolled {zone.name} &amp; rested at the Inn:
              </p>
              <div className="offline-stats">
                <div>
                  <span>Monsters Slain</span>
                  <strong>{offlineSummary.kills}</strong>
                </div>
                <div>
                  <span>XP Earned</span>
                  <strong className="xp-text">+{offlineSummary.xpGained} XP</strong>
                </div>
                <div>
                  <span>Rested XP</span>
                  <strong className="rested-text">+{offlineSummary.restedGained}</strong>
                </div>
                <div>
                  <span>Gold Found</span>
                  <strong className="gold-text">
                    +{formatCurrencyText(offlineSummary.copperGained)}
                  </strong>
                </div>
              </div>
              {offlineSummary.itemsFound.length > 0 && (
                <div className="offline-items">
                  <div className="section-label">Loot Stashed in Bag</div>
                  {offlineSummary.itemsFound.map((itm) => (
                    <div key={itm.id} style={{ color: RARITY_COLORS[itm.rarity], fontSize: '0.82rem' }}>
                      {itm.icon} [{itm.name}] (i{itm.itemLevel})
                    </div>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="btn-gold btn-full"
                onClick={() => setOfflineSummary(null)}
              >
                Collect &amp; Resume Adventure
              </button>
            </div>
          </div>
        )}

        {/* Top Bar: Zone, Gold, Mute, Stealth Boss Key */}
        <header className="top-bar">
          <button
            type="button"
            className="zone-pill"
            onClick={() => setActiveTab('world')}
            title="Open World Map"
          >
            <span className="zone-dot" />
            <span>{zone.name}</span>
          </button>

          <div className="top-bar-right">
            <span className="top-gold">{formatCurrencyText(player.copper)}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={handleToggleSound}
              title={player.soundEnabled ? 'Mute SFX' : 'Unmute SFX'}
              aria-label="Toggle Sound"
            >
              {player.soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
            <button
              type="button"
              className="icon-btn stealth-trigger"
              onClick={() => setStealthMode(true)}
              title="Boss Key: Instant Spreadsheet Stealth Mode (Esc / B)"
              aria-label="Spreadsheet Stealth Mode"
            >
              <Briefcase size={16} />
            </button>
          </div>
        </header>

        {/* Main Content Switch */}
        {activeTab === 'battle' ? (
          <main className="battle-screen">
            {/* Unit Frames */}
            <div className="unit-frames">
              {/* Player Unit Frame */}
              <div className="unit-frame player-frame">
                <div className="uf-top">
                  <span className="uf-lvl" style={{ borderColor: cls.color }}>
                    {player.level}
                  </span>
                  <span className="uf-name" style={{ color: cls.color }}>
                    {player.name}
                  </span>
                </div>
                <div className="bar hp-bar">
                  <div className="bar-fill hp-fill" style={{ width: `${hpPct}%` }} />
                  <span className="bar-text">
                    {Math.ceil(player.hp)}/{stats.maxHp}
                  </span>
                </div>
                <div className={`bar res-bar res-${cls.resourceType}`}>
                  <div className="bar-fill" style={{ width: `${resPct}%` }} />
                  <span className="bar-text">
                    {Math.floor(player.resource)}/{stats.maxResource}
                  </span>
                </div>
                {snapshot.buffs.length > 0 && (
                  <div className="aura-row">
                    {snapshot.buffs.map((b) => (
                      <span key={b.id} className="aura-chip" style={{ borderColor: b.color }}>
                        {b.icon} {Math.ceil(b.remaining)}s
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Enemy Unit Frame */}
              <div className={`unit-frame enemy-frame ${enemy?.def.isBoss ? 'boss-frame' : ''}`}>
                {enemy ? (
                  <>
                    <div className="uf-top">
                      <span className="uf-name enemy-name">
                        {enemy.def.isBoss ? '👑 ' : ''}
                        {enemy.def.name}
                      </span>
                      <span className={`uf-lvl ${enemy.def.isBoss ? 'boss-lvl' : ''}`}>
                        {enemy.level}
                      </span>
                    </div>
                    <div className="bar hp-bar">
                      <div className="bar-fill enemy-hp-fill" style={{ width: `${enemyHpPct}%` }} />
                      <span className="bar-text">
                        {Math.ceil(enemy.hp)}/{enemy.maxHp}
                      </span>
                    </div>
                    {enemy.casting ? (
                      <div className="bar enemy-cast-bar">
                        <div
                          className="bar-fill enemy-cast-fill"
                          style={{
                            width: `${Math.min(
                              100,
                              (enemy.casting.progress / enemy.casting.duration) * 100
                            )}%`,
                            background: enemy.casting.color,
                          }}
                        />
                        <span className="bar-text">⚡ {enemy.casting.name}</span>
                      </div>
                    ) : (
                      <div className="enemy-sub-line">
                        {enemy.stunnedRemaining > 0
                          ? '⭐ Stunned!'
                          : enemy.slowedRemaining > 0
                            ? '❄️ Chilled'
                            : enemy.def.title ?? `Lv ${enemy.level} Foe`}
                      </div>
                    )}
                    {enemy.dots.length > 0 && (
                      <div className="aura-row right">
                        {enemy.dots.map((d) => (
                          <span key={d.id} className="aura-chip" style={{ borderColor: d.color }}>
                            🔥 {Math.ceil(d.remaining)}s
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="enemy-empty">Scanning zone...</div>
                )}
              </div>
            </div>

            {/* Animated Canvas Battleground + Floating Quest/Loot Overlays */}
            <div className="arena-container">
              <BattleCanvas engineRef={engineRef} onTapEnemy={handleTapEnemy} />

              {trackedQuest && (
                <button
                  type="button"
                  className={`quest-tracker-pill ${trackedReady ? 'ready' : ''}`}
                  onClick={() =>
                    trackedReady ? handleTurnInQuest(trackedQuest.id) : setActiveTab('quests')
                  }
                >
                  <span className="qt-mark">{trackedReady ? '?' : '!'}</span>
                  <span className="qt-text">
                    {trackedQuest.title}: {trackedProg}/{trackedQuest.requiredCount}
                  </span>
                  {trackedReady && <span className="qt-claim">Claim</span>}
                </button>
              )}

              {snapshot.lastLootBanner && (
                <div
                  className="loot-toast"
                  style={{ borderColor: RARITY_COLORS[snapshot.lastLootBanner.item.rarity] }}
                >
                  <div className="loot-toast-left">
                    <span>{snapshot.lastLootBanner.item.icon}</span>
                    <div>
                      <div
                        className="loot-toast-name"
                        style={{ color: RARITY_COLORS[snapshot.lastLootBanner.item.rarity] }}
                      >
                        {snapshot.lastLootBanner.item.name}
                      </div>
                      <div className="loot-toast-sub">
                        {snapshot.lastLootBanner.isUpgrade
                          ? '▲ Gear Upgrade!'
                          : `Item Lv ${snapshot.lastLootBanner.item.itemLevel}`}
                      </div>
                    </div>
                  </div>
                  {snapshot.lastLootBanner.isUpgrade &&
                    snapshot.lastLootBanner.item.slot !== 'junk' && (
                      <button
                        type="button"
                        className="btn-gold btn-xs"
                        onClick={() => handleEquip(snapshot.lastLootBanner!.item.id)}
                      >
                        Equip
                      </button>
                    )}
                </div>
              )}
            </div>

            {/* Compact Combat Ticker (2 latest lines) */}
            <div className="combat-ticker">
              {snapshot.combatLog.slice(0, 2).map((entry) => (
                <div key={entry.id} className={`ticker-line ticker-${entry.kind}`}>
                  {entry.text}
                </div>
              ))}
            </div>

            {/* WoW Mobile Action Bar */}
            <ActionBar
              snapshot={snapshot}
              onCast={handleCast}
              onUsePotion={handleUsePotion}
              onToggleAuto={handleToggleAuto}
              onSummonBoss={handleSummonBoss}
            />
          </main>
        ) : activeTab === 'quests' ? (
          <QuestsPanel
            player={player}
            onAcceptQuest={handleAcceptQuest}
            onTurnInQuest={handleTurnInQuest}
            onSummonBoss={handleSummonBoss}
          />
        ) : activeTab === 'character' ? (
          <CharacterPanel
            player={player}
            stats={stats}
            onEquip={handleEquip}
            onSellItem={handleSellItem}
            onSellAllJunk={handleSellAllJunk}
            onToggleAutoSell={handleToggleAutoSell}
          />
        ) : activeTab === 'talents' ? (
          <TalentsPanel
            player={player}
            onLearnTalent={handleLearnTalent}
            onRespecTalents={handleRespecTalents}
          />
        ) : (
          <WorldTavernPanel
            player={player}
            onTravel={handleTravel}
            onBuyPotion={handleBuyPotion}
            onBuyMysteryCrate={handleBuyMysteryCrate}
            onRestAtInn={handleRestAtInn}
            onResetCharacter={handleResetCharacter}
          />
        )}

        {/* Classic WoW XP Bar (Blue when Rested, Purple normally) */}
        <div className="xp-strip" title={player.restedXp > 0 ? `Rested Bonus: ${player.restedXp} XP (2x XP!)` : 'Experience'}>
          <div
            className={`xp-fill ${player.restedXp > 0 ? 'rested' : ''}`}
            style={{ width: `${xpPct}%` }}
          />
          <span className="xp-label">
            XP {player.xp}/{player.xpToNext} ({Math.floor(xpPct)}%)
            {player.restedXp > 0 ? ' · 2x Rested' : ''}
          </span>
        </div>

        {/* Mobile Bottom Navigation */}
        <nav className="bottom-nav" aria-label="Game Navigation">
          <button
            type="button"
            className={`nav-btn ${activeTab === 'battle' ? 'active' : ''}`}
            onClick={() => setActiveTab('battle')}
          >
            <Swords size={19} />
            <span>Battle</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activeTab === 'quests' ? 'active' : ''}`}
            onClick={() => setActiveTab('quests')}
          >
            <ScrollText size={19} />
            <span>Quests</span>
            {(readyQuestCount > 0 || availableQuestCount > 0) && (
              <span className={`nav-badge ${readyQuestCount > 0 ? 'gold' : ''}`}>
                {readyQuestCount > 0 ? '?' : '!'}
              </span>
            )}
          </button>

          <button
            type="button"
            className={`nav-btn ${activeTab === 'character' ? 'active' : ''}`}
            onClick={() => setActiveTab('character')}
          >
            <Backpack size={19} />
            <span>Hero</span>
            {upgradeInBagCount > 0 && <span className="nav-badge green">▲</span>}
          </button>

          <button
            type="button"
            className={`nav-btn ${activeTab === 'talents' ? 'active' : ''}`}
            onClick={() => setActiveTab('talents')}
          >
            <Sparkles size={19} />
            <span>Talents</span>
            {unspentTalents > 0 && <span className="nav-badge gold">{unspentTalents}</span>}
          </button>

          <button
            type="button"
            className={`nav-btn ${activeTab === 'world' ? 'active' : ''}`}
            onClick={() => setActiveTab('world')}
          >
            <Compass size={19} />
            <span>Map/Inn</span>
          </button>
        </nav>
      </div>
    </div>
  );
};

export default App;
