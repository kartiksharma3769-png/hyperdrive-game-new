import { useState } from 'react';
import type { PlayerProfile } from '../types/game';
import { decodeProfile, saveProfile } from '../utils/storage';

export function PilotVault({ profile, onClose }: { profile: PlayerProfile; onClose: () => void }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [rows, setRows] = useState<{ pilot: string; best: number }[]>([]);
  async function action(op: 'save' | 'load' | 'delete' | 'share' | 'board') {
    if (busy) return;
    if (
      op === 'save' &&
      key &&
      !confirm(
        'A new backup creates a new key. Keep your old key to access or delete the previous backup. Continue?',
      )
    )
      return;
    if (op === 'delete' && !confirm('Delete this server backup and its score permanently?')) return;
    setBusy(true);
    try {
      const write = op === 'save' || op === 'share' || op === 'delete';
      const response = await fetch(
        op === 'board' ? '/api/daily' : op === 'share' ? '/api/pilot/share' : '/api/pilot',
        {
          method: op === 'delete' ? 'DELETE' : write ? 'POST' : 'GET',
          headers: {
            'Content-Type': 'application/json',
            ...(op === 'save' || op === 'board' ? {} : { Authorization: 'Bearer ' + key }),
          },
          body: write ? JSON.stringify(op === 'save' ? profile : {}) : undefined,
          signal: AbortSignal.timeout(10000),
          redirect: 'error',
        },
      );
      if (!response.ok) {
        setNotice(
          response.status === 401
            ? 'Invalid backup key'
            : response.status === 409
              ? 'Back up a completed Daily run from today first.'
              : 'Service unavailable. Your local game is unchanged.',
        );
        return;
      }
      if (op === 'delete') {
        setRows([]);
        setKey('');
        setNotice('Backup removed');
        return;
      }
      const result = await response.json();
      if (op === 'save') {
        setKey(result.key);
        setNotice('Saved. Copy this private key before closing. Pilot ' + result.pilot);
      }
      if (op === 'board') {
        setRows(result);
        setNotice(result.length ? 'Today · UTC · unverified scores' : 'No scores shared today');
      }
      if (op === 'share') setNotice('Shared as ' + result.pilot);
      if (op === 'load') {
        const next = decodeProfile(JSON.stringify(result));
        if (
          !confirm(
            'Replace local progress with ' +
              next.totalRuns +
              ' flights and ' +
              next.credits +
              ' credits?',
          )
        )
          return;
        if (saveProfile(next)) window.location.reload();
        else setNotice('Cannot write to local storage.');
      }
    } catch {
      setNotice('Service unavailable. Check your connection or server.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="fixed inset-0 z-[150] bg-black/80 grid place-items-center p-3 pointer-events-auto">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Pilot vault"
        className="w-full max-w-md max-h-[92cqh] overflow-auto rounded-2xl border border-cyan-500/40 p-5 bg-slate-950 text-white space-y-3"
      >
        <button className="float-right px-3" disabled={busy} onClick={onClose}>
          Close
        </button>
        <h2 className="font-orbitron text-cyan-200">PILOT VAULT</h2>
        <p className="text-sm">
          Back up your game profile to this server. Each snapshot has a separate private key. Anyone
          with it can restore, share or delete that snapshot. Keep it safe.
        </p>
        <input
          aria-label="Backup key"
          autoComplete="off"
          spellCheck={false}
          placeholder="Private backup key"
          className="bg-slate-800 rounded p-2 w-full font-mono text-sm"
          style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
          value={key}
          onChange={(e) => setKey(e.target.value.trim())}
        />
        <div className="grid grid-cols-2 gap-2">
          {(['save', 'load', 'delete', 'share', 'board'] as const).map((op) => (
            <button
              key={op}
              disabled={busy || (op !== 'save' && op !== 'board' && !/^[\w-]{32}$/.test(key))}
              className="rounded bg-cyan-900 p-2 disabled:opacity-40"
              onClick={() => action(op)}
            >
              {
                {
                  save: 'New backup',
                  load: 'Restore',
                  delete: 'Delete backup',
                  share: 'Publish daily score',
                  board: 'Daily top 20',
                }[op]
              }
            </button>
          ))}
        </div>
        <p className="text-sm text-slate-300">
          Unranked · publishing displays a random pilot ID and the saved Daily score until midnight
          UTC.
        </p>
        <p role="status" className="text-amber-200">
          {busy ? 'Connecting…' : notice}
        </p>
        {rows.map((row, i) => (
          <div key={row.pilot} className="flex justify-between font-mono">
            <span>
              {i + 1} · {row.pilot}
            </span>
            {row.best}
          </div>
        ))}
      </section>
    </div>
  );
}
