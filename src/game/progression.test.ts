import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyRecord, intersectsTunnel, passBonus } from './progression';
import {
  SAVE_KEY,
  createDefaultProfile,
  decodeProfile,
  saveProfile,
  loadProfile,
  resetStoredProfile,
} from '../utils/storage';

test('only current UTC Daily can raise the daily best', () => {
  const p = { ...createDefaultProfile(), dailyBestDate: 'today', dailyBestScore: 82 };
  for (const mode of ['SUNRISE', 'APOCALYPSE', 'ENDLESS'] as const)
    assert.equal(dailyRecord(p, mode, 'today', 'today', 100).dailyBestScore, 82);
  assert.equal(dailyRecord(p, 'DAILY', 'today', 'today', 100).dailyBestScore, 100);
  assert.equal(dailyRecord(p, 'DAILY', 'today', 'tomorrow', 100).dailyBestScore, 0);
  assert.equal(dailyRecord(p, 'DAILY', 'today', 'today', 12).dailyBestScore, 82);
});

test('tunnel side collision starts and ends at swept bounds', () => {
  assert.equal(intersectsTunnel(-20, -7.4, 11), false);
  assert.equal(intersectsTunnel(7.4, 14, 11), false);
  assert.equal(intersectsTunnel(-20, 20, 11), true);
  assert.equal(intersectsTunnel(-8, -7.3, 11), true);
});

test('precision pass streak expires and has a cap', () => {
  assert.equal(passBonus(5, 10, 50).points, 1250);
  assert.equal(passBonus(5, 10, 331).points, 250);
  assert.equal(passBonus(2, 10, 120).chain, 3);
});

test('missing storage is recoverable and writes report failure', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw Error('blocked');
    },
  });
  const p = loadProfile();
  assert.equal(p.credits, 1200);
  assert.equal(saveProfile(p), false);
});

test('malformed values cannot poison stats or active contracts', () => {
  const p = decodeProfile(
    JSON.stringify({
      credits: -1,
      unlockedShips: null,
      contracts: [null, null, null],
      upgrades: { solar: 200 },
      shipUpgrades: { VALKYRIE: { xp: 99 } },
      freeAdQuadsRemaining: 122,
      sfxVolume: 3,
    }),
  );
  assert.equal(p.credits, 1200);
  assert.equal(p.sfxVolume, 1);
  assert.equal(p.shipUpgrades.VALKYRIE?.xp, 0);
  assert.equal(p.upgrades.solar, 1);
  assert.equal(p.freeAdQuadsRemaining, 3);
  assert.ok(p.contracts[0].title);
  assert.ok(p.unlockedShips.includes(p.selectedShip));
});

test('backup survives invalid current save, reset removes both', () => {
  const store = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: store.get.bind(store),
      setItem: store.set.bind(store),
      removeItem: store.delete.bind(store),
    },
  });
  const p = createDefaultProfile();
  assert.ok(saveProfile({ ...p, credits: 301 }));
  assert.ok(saveProfile({ ...p, credits: 302 }));
  store.set(SAVE_KEY, '{');
  assert.equal(loadProfile().credits, 301);
  resetStoredProfile();
  store.delete(SAVE_KEY);
  assert.equal(loadProfile().credits, 1200);
});
