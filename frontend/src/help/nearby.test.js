// Help → places near her: Mela's server first, OpenStreetMap only as the backup. fetch is faked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearbyPlaces } from './nearby.js';

const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

test('asks Mela\'s server with a rounded position and sorts nearest first', async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return reply({ places: [
      { id: 'n1', kind: 'hospital', name: 'Far Hospital', at: [38.80, 9.05], phone: null, area: '', subcity: '' },
      { id: 'n2', kind: 'police', name: 'Near Police', at: [38.7614, 9.0109], phone: '991', area: '', subcity: '' },
    ] });
  };
  const list = await nearbyPlaces([38.761234, 9.010987], 'en');
  assert.equal(calls.length, 1);
  assert.equal(calls[0], '/api/help/nearby?lat=9.01&lng=38.76&lang=en');
  assert.deepEqual(list.map((p) => p.name), ['Near Police', 'Far Hospital']);
  assert.ok(list[0].away < 100);
});

test('falls back to OpenStreetMap when our server is down', async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).startsWith('/api/')) return reply({}, 503);
    return reply([{ osm_type: 'node', osm_id: 7, type: 'police', category: 'amenity', name: 'Backup Police',
      lon: '38.70', lat: '9.20', extratags: {}, address: {} }]);
  };
  const list = await nearbyPlaces([38.70, 9.20], 'om');
  assert.ok(calls[1].startsWith('https://nominatim.openstreetmap.org/search?'));
  assert.equal(list[0].name, 'Backup Police');
});
