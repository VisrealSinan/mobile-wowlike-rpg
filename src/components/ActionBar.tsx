import React, { useState } from 'react';
import { Bot, Skull } from 'lucide-react';
import { CLASSES } from '../game/classes';
import { CombatSnapshot } from '../game/engine';
import { AbilityDef } from '../game/types';

interface ActionBarProps {
  snapshot: CombatSnapshot;
  onCast: (abilityId: string) => void;
  onUsePotion: () => void;
  onToggleAuto: () => void;
  onSummonBoss: () => void;
}

export const ActionBar: React.FC<ActionBarProps> = ({
  snapshot,
  onCast,
  onUsePotion,
  onToggleAuto,
  onSummonBoss,
}) => {
  const [inspectAbility, setInspectAbility] = useState<AbilityDef | null>(null);
  const { player, enemy, gcdRemaining, gcdDuration, cooldowns, activeCast, autoSwingProgress, procs } =
    snapshot;
  const cls = CLASSES[player.classId];
  const enemyCastingInterruptible = Boolean(enemy?.casting && enemy.casting.interruptible);

  const isBossActive = Boolean(enemy?.def.isBoss);

  return (
    <div className="actionbar-wrap">
      {/* Cast Bar & Auto-Attack Swing Bar */}
      <div className="cast-swing-row">
        {activeCast ? (
          <div className="castbar">
            <div
              className="castbar-fill"
              style={{
                width: `${Math.min(100, (activeCast.progress / activeCast.duration) * 100)}%`,
                background: activeCast.color,
              }}
            />
            <span className="castbar-text">
              {activeCast.name}{' '}
              {Math.max(0, activeCast.duration - activeCast.progress).toFixed(1)}s
            </span>
          </div>
        ) : (
          <div className="swingbar">
            <div className="swingbar-fill" style={{ width: `${autoSwingProgress * 100}%` }} />
            <span className="swingbar-label">
              {snapshot.deathTimer > 0
                ? `Spirit Healer reviving (${snapshot.deathTimer.toFixed(1)}s)...`
                : enemy
                  ? cls.id === 'warrior' || cls.id === 'rogue'
                    ? 'Auto-Attack Swing'
                    : 'Wand / Staff Shot'
                  : 'Resting between pulls...'}
            </span>
          </div>
        )}
      </div>

      {/* Rogue Combo Points */}
      {cls.id === 'rogue' && (
        <div className="combo-row" aria-label={`Combo points: ${player.comboPoints} of 5`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <span
              key={n}
              className={`combo-pip ${player.comboPoints >= n ? 'filled' : ''}`}
            />
          ))}
          <span className="combo-label">COMBO</span>
        </div>
      )}

      {/* Optional Spell Tooltip Preview */}
      {inspectAbility && (
        <div className="spell-inspect-banner" onClick={() => setInspectAbility(null)}>
          <div className="spell-inspect-title">
            <span>
              {inspectAbility.icon} {inspectAbility.name}
            </span>
            <span className="spell-inspect-meta">
              {inspectAbility.cost > 0
                ? `${inspectAbility.cost} ${cls.resourceType}`
                : inspectAbility.cost < 0
                  ? `+${Math.abs(inspectAbility.cost)} ${cls.resourceType}`
                  : 'Free'}{' '}
              · {inspectAbility.castTime > 0 ? `${inspectAbility.castTime}s cast` : 'Instant'}
              {inspectAbility.cooldown > 0 ? ` · ${inspectAbility.cooldown}s CD` : ''}
            </span>
          </div>
          <div className="spell-inspect-desc">{inspectAbility.description}</div>
        </div>
      )}

      {/* 5-Slot WoW Spell Action Bar */}
      <div className="spell-grid">
        {cls.abilities.map((ability, idx) => {
          const cd = cooldowns[ability.id] ?? 0;
          const hasProc = Boolean(ability.procConsume && (procs[ability.procConsume] ?? 0) > 0);
          const isInterruptAlert = ability.effectType === 'interrupt' && enemyCastingInterruptible && cd <= 0;
          const isExecuteReady =
            ability.effectType === 'execute' &&
            (hasProc || Boolean(enemy && enemy.hp / enemy.maxHp <= 0.35));
          const isFinisherFull = ability.effectType === 'finisher' && player.comboPoints >= 4;

          const effectiveCost = hasProc ? 0 : ability.cost;
          const lowResource = effectiveCost > 0 && player.resource < effectiveCost;
          const blockedExecute = ability.effectType === 'execute' && !isExecuteReady;
          const blockedCombo = Boolean(ability.requiresCombo && player.comboPoints <= 0);
          const onGcd = gcdRemaining > 0 && ability.effectType !== 'interrupt';
          const disabled =
            snapshot.deathTimer > 0 ||
            !enemy ||
            cd > 0 ||
            lowResource ||
            blockedExecute ||
            blockedCombo;

          const gcdPct = onGcd && cd <= 0 ? (gcdRemaining / gcdDuration) * 100 : 0;

          return (
            <button
              key={ability.id}
              type="button"
              className={`spell-btn ${disabled ? 'disabled' : ''} ${
                hasProc || isExecuteReady || isFinisherFull ? 'proc-glow' : ''
              } ${isInterruptAlert ? 'interrupt-alert' : ''}`}
              style={{ '--spell-color': ability.color } as React.CSSProperties}
              onClick={() => onCast(ability.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                setInspectAbility((cur) => (cur?.id === ability.id ? null : ability));
              }}
              aria-label={ability.name}
            >
              <span className="spell-hotkey">{idx + 1}</span>
              <span className="spell-icon">{ability.icon}</span>
              <span className="spell-name">{ability.name.split(' ')[0]}</span>

              {effectiveCost > 0 && (
                <span className={`spell-cost ${lowResource ? 'low' : ''}`}>{effectiveCost}</span>
              )}

              {gcdPct > 0 && (
                <div className="gcd-overlay" style={{ height: `${gcdPct}%` }} />
              )}

              {cd > 0 && (
                <div className="cd-overlay">
                  <span>{cd >= 10 ? Math.ceil(cd) : cd.toFixed(1)}</span>
                </div>
              )}

              {isInterruptAlert && <span className="interrupt-tag">STOP!</span>}
              {hasProc && <span className="proc-tag">FREE!</span>}
            </button>
          );
        })}
      </div>

      {/* Utility Strip: Potion, Auto-Battle, Boss Summon */}
      <div className="utility-row">
        <button
          type="button"
          className={`util-btn potion-btn ${player.potions <= 0 ? 'disabled' : ''}`}
          onClick={onUsePotion}
          disabled={player.potions <= 0 || snapshot.deathTimer > 0}
        >
          <span>🧪</span>
          <span>Potion ({player.potions})</span>
        </button>

        <button
          type="button"
          className={`util-btn auto-btn ${player.autoCombat ? 'active' : ''}`}
          onClick={onToggleAuto}
        >
          <Bot size={15} />
          <span>Auto: {player.autoCombat ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          className={`util-btn boss-btn ${isBossActive ? 'active' : ''}`}
          onClick={onSummonBoss}
          disabled={isBossActive || snapshot.deathTimer > 0}
        >
          <Skull size={15} />
          <span>{isBossActive ? 'Boss Fight!' : 'Boss'}</span>
        </button>
      </div>
    </div>
  );
};
