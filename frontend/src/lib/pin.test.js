import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { checkPin, formatCode, isRecoveryCode, isSetUp, resetPin, setupPins, validPin, waitMinutes } from './pin.js';
import { getMeta, wipeAll } from './db.js';
import { lockJson, unlockJson } from './crypto.js';

beforeEach(wipeAll);

describe('PIN rules', () => {
  it('accepts 4 to 6 digits only', () => {
    expect(validPin('1234')).toBe(true);
    expect(validPin('123456')).toBe(true);
    expect(validPin('123')).toBe(false);
    expect(validPin('12a4')).toBe(false);
  });
  it('waits longer after each block of wrong tries', () => {
    expect([0, 1, 2, 3, 4, 9].map(waitMinutes)).toEqual([5, 5, 15, 30, 60, 60]);
  });
  it('shows the code in groups of 4', () => {
    expect(formatCode('1234567812345678')).toBe('1234 5678 1234 5678');
  });
});

describe('setup and unlock', () => {
  it('opens with the PIN, recognises the emergency PIN, refuses others', async () => {
    expect(await isSetUp()).toBe(false);
    const { key, code } = await setupPins('2580', '1111');
    expect(await isSetUp()).toBe(true);
    expect(code).toMatch(/^\d{16}$/);

    const box = await lockJson(key, { note: 'test' });
    const opened = await checkPin('2580');
    expect(opened.mode).toBe('vault');
    expect(await unlockJson(opened.key, box)).toEqual({ note: 'test' });

    expect((await checkPin('1111')).mode).toBe('sos');
    expect((await checkPin('9999')).mode).toBe('wrong');
  });

  it('never stores the PIN or the code', async () => {
    const { code } = await setupPins('2580', '1111');
    const all = JSON.stringify(await Promise.all(['pinBox', 'codeBox', 'sosBox', 'tries'].map(getMeta)));
    expect(all).not.toContain('2580');
    expect(all).not.toContain(code);
  });

  it('counts wrong tries and resets them on the right PIN', async () => {
    await setupPins('2580', '1111');
    await checkPin('0000');
    await checkPin('0001');
    expect((await getMeta('tries')).count).toBe(2);
    await checkPin('2580');
    expect((await getMeta('tries')).count).toBe(0);
  });
});

describe('recovery code', () => {
  it('sets a new PIN and keeps the same vault key', async () => {
    const { key, code } = await setupPins('2580', '1111');
    const box = await lockJson(key, 'evidence');
    expect(await isRecoveryCode(code)).toBe(true);
    expect(await isRecoveryCode('0'.repeat(16))).toBe(false);

    const res = await resetPin(code, '4321');
    expect(res.ok).toBe(true);
    expect(await unlockJson(res.key, box)).toBe('evidence');
    expect((await checkPin('4321')).mode).toBe('vault');
    expect((await checkPin('2580')).mode).toBe('wrong');
  });

  it('refuses the emergency PIN as the new PIN', async () => {
    const { code } = await setupPins('2580', '1111');
    expect((await resetPin(code, '1111')).why).toBe('sos');
  });
});
