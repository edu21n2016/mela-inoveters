// Navigate's place search and walking routes: our server first, OpenStreetMap only as the backup,
// and her own position blurred before it leaves the phone. fetch is faked here: no network.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { searchPlaces, walkingRoutes } from './routing.js';

let calls;
const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const OSRM = {
  code: 'Ok',
  routes: [{
    distance: 1500,
    geometry: { coordinates: [[38.76, 9.01], [38.755, 9.02], [38.75, 9.03]] },
    legs: [{ steps: [
      { name: 'Churchill Avenue', distance: 1000, maneuver: { type: 'depart', location: [38.76, 9.01] } },
      { name: 'Adwa Street', distance: 500, maneuver: { type: 'turn', modifier: 'left', location: [38.755, 9.02] } },
      { name: '', distance: 0, maneuver: { type: 'arrive', location: [38.75, 9.03] } },
    ] }],
  }],
};

function fakeFetch(handler) {
  globalThis.fetch = async (url) => { calls.push(String(url)); return handler(String(url)); };
}
beforeEach(() => { calls = []; });

test('place search asks Mela\'s server, with her position rounded to about 1 km', async () => {
  fakeFetch(() => reply({ places: [{ name: 'Piassa', detail: 'Addis Ababa', at: [38.7549, 9.0346] }] }));
  const places = await searchPlaces('Piassa', [38.763456, 9.012345], 'am');
  assert.deepEqual(places, [{ name: 'Piassa', detail: 'Addis Ababa', at: [38.7549, 9.0346] }]);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].startsWith('/api/places/search?'));
  const q = new URLSearchParams(calls[0].split('?')[1]);
  assert.equal(q.get('q'), 'Piassa');
  assert.equal(q.get('lang'), 'am');
  assert.equal(q.get('lat'), '9.01');
  assert.equal(q.get('lng'), '38.76');
  assert.ok(!calls[0].includes('38.7634'));
});

test('place search without her position sends no position', async () => {
  fakeFetch(() => reply({ places: [] }));
  await searchPlaces('Bole', null);
  assert.ok(!calls[0].includes('lat=') && !calls[0].includes('lng='));
});

test('when our server is down, search still works through OpenStreetMap', async () => {
  fakeFetch((url) => (url.startsWith('/api/')
    ? reply({ detail: 'down' }, 503)
    : reply([
      { display_name: 'Piassa, Arada, Addis Ababa, Ethiopia', lon: '38.7525', lat: '9.0350' },
      { display_name: 'Piassa, Arada, Addis Ababa, Ethiopia', lon: '38.7526', lat: '9.0351' },
    ])));
  const places = await searchPlaces('Piassa', [38.7634, 9.0123]);
  assert.equal(calls.length, 2);
  assert.ok(calls[1].startsWith('https://nominatim.openstreetmap.org/search?'));
  assert.deepEqual(places, [{ name: 'Piassa', detail: 'Arada, Addis Ababa', at: [38.7525, 9.035] }]);
});

test('no internet at all: search gives an error the screen can show', async () => {
  fakeFetch(() => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(searchPlaces('Piassa', null));
});

test('walking routes: start blurred to about 100 m, turns and minutes worked out', async () => {
  fakeFetch(() => reply(OSRM));
  const [r] = await walkingRoutes([38.763456, 9.012345], [38.75, 9.03]);
  assert.ok(calls[0].startsWith('/api/routes/walk?from=38.763,9.012&to=38.75,9.03'));
  assert.equal(r.via, 'Churchill Avenue');
  assert.equal(r.meters, 1500);
  assert.equal(r.minutes, 20);
  assert.deepEqual(r.steps, [{ i: 1, turn: 'left', name: 'Adwa Street' }]);
  assert.equal(r.path.length, 3);
});

test('"no route" from our server is not sent to OpenStreetMap again', async () => {
  fakeFetch(() => reply({ detail: 'No walking route found' }, 404));
  await assert.rejects(walkingRoutes([38.76, 9.01], [40, 12]));
  assert.equal(calls.length, 1);
});

test('when our server is down, routes come from the OpenStreetMap foot router', async () => {
  fakeFetch((url) => (url.startsWith('/api/') ? reply({}, 502) : reply(OSRM)));
  const routes = await walkingRoutes([38.76, 9.01], [38.75, 9.03]);
  assert.equal(routes.length, 1);
  assert.ok(calls[1].startsWith('https://routing.openstreetmap.de/routed-foot/route/v1/foot/38.76,9.01;38.75,9.03'));
});
