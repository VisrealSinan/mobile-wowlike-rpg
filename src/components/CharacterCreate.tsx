import React, { useState } from 'react';
import { CLASS_LIST, CLASSES } from '../game/classes';
import { ClassId } from '../game/types';

interface CharacterCreateProps {
  onCreate: (name: string, classId: ClassId) => void;
}

const RANDOM_NAMES = [
  'Thalor',
  'Vaelis',
  'Kaelen',
  'Sylvara',
  'Brannok',
  'Lyra',
  'Dorian',
  'Morgath',
  'Elowen',
  'Garrik',
];

export const CharacterCreate: React.FC<CharacterCreateProps> = ({ onCreate }) => {
  const [selected, setSelected] = useState<ClassId>('warrior');
  const [name, setName] = useState(() => RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)]);
  const cls = CLASSES[selected];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreate(name.trim() || 'Adventurer', selected);
  };

  return (
    <div className="create-screen">
      <div className="create-header">
        <div className="create-crest">⚔️</div>
        <h1>EMBERFALL</h1>
        <p className="create-sub">Pocket Classic RPG · One-Handed &amp; Desk Stealth Ready</p>
      </div>

      <form className="create-form" onSubmit={handleSubmit}>
        <label className="create-label">
          <span>Hero Name</span>
          <div className="create-name-row">
            <input
              type="text"
              maxLength={16}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter hero name..."
              className="create-input"
            />
            <button
              type="button"
              className="btn-secondary btn-dice"
              onClick={() =>
                setName(RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)])
              }
              title="Random Name"
            >
              🎲
            </button>
          </div>
        </label>

        <div className="create-section-title">Choose Your Class</div>
        <div className="class-grid">
          {CLASS_LIST.map((c) => {
            const active = c.id === selected;
            return (
              <button
                key={c.id}
                type="button"
                className={`class-card ${active ? 'selected' : ''}`}
                style={{ '--class-color': c.color } as React.CSSProperties}
                onClick={() => setSelected(c.id)}
              >
                <div className="class-card-top">
                  <span className="class-card-icon">{c.abilities[0].icon}</span>
                  <div>
                    <div className="class-card-name" style={{ color: c.color }}>
                      {c.name}
                    </div>
                    <div className="class-card-res">{c.resourceType.toUpperCase()}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="class-preview-card">
          <div className="class-preview-head">
            <span style={{ color: cls.color, fontWeight: 700 }}>{cls.name}</span>
            <span className="class-preview-title">{cls.title}</span>
          </div>
          <p className="class-preview-lore">{cls.lore}</p>
          <div className="class-preview-spells">
            {cls.abilities.map((a) => (
              <div key={a.id} className="preview-spell-chip" title={a.description}>
                <span>{a.icon}</span>
                <span>{a.name}</span>
              </div>
            ))}
          </div>
        </div>

        <button type="submit" className="btn-gold btn-enter">
          Enter Emberfall
        </button>

        <div className="create-work-tip">
          💼 Pro tip for work: Sound starts <strong>muted</strong>, <strong>Auto-Battle</strong>{' '}
          can grind while you reply to emails, and the top-right <strong>Briefcase</strong> button
          triggers instant Spreadsheet Stealth Mode.
        </div>
      </form>
    </div>
  );
};
