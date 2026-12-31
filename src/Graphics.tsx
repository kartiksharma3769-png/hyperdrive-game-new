import { createRoot, type Root } from 'react-dom/client';
import { useState } from 'react';
import { advancedLabels, effectsDefaults, type Effect } from './game/graphics';
const levels = ['Auto', 'Low', 'Medium', 'High', 'Ultra'] as const;
type Level = (typeof levels)[number];
type Prefs = { level: Level; effects: typeof effectsDefaults };
let root: Root | undefined;
export function unmount() {
  root?.unmount();
  root = undefined;
}
export function mount(el: HTMLElement, initial: Prefs, status: string, change: (p: Prefs) => void) {
  function Options() {
    const [prefs, set] = useState(initial);
    const update = (p: Prefs) => {
      set(p);
      change(p);
    };
    const rich = prefs.level === 'High' || prefs.level === 'Ultra';
    return (
      <section className="graphics">
        <small>Graphics · {status}</small>
        <div className="tiers">
          {levels.map((level) => (
            <button
              key={level}
              aria-pressed={level === prefs.level}
              onClick={() => update({ ...prefs, level })}
            >
              {level}
            </button>
          ))}
        </div>
        {rich && status === 'WebGL 2' && (
          <div className="fx">
            {(Object.keys(advancedLabels) as Effect[]).map((key) => (
              <button
                key={key}
                aria-pressed={prefs.effects[key]}
                onClick={() =>
                  update({ ...prefs, effects: { ...prefs.effects, [key]: !prefs.effects[key] } })
                }
              >
                {advancedLabels[key]} · {prefs.effects[key] ? 'On' : 'Off'}
              </button>
            ))}
          </div>
        )}
        <p>
          {status === 'WebGL 2'
            ? 'High and Ultra enable extra effects. Auto adjusts to frame time.'
            : '2D flight mode. 3D effects need WebGL 2.'}
        </p>
      </section>
    );
  }
  root = createRoot(el);
  root.render(<Options />);
}
