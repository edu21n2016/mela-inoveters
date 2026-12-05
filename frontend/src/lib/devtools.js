// Developer helpers. Loaded ONLY by `npm run dev` (see main.jsx); never part of the real app.
// In the browser console (F12 → Console):
//   mela.help()    how to open the hidden part
//   mela.status()  is a PIN set? how many saved records?
//   mela.reset()   delete the PIN and everything saved, then reload (start fresh, no site-data clearing)
import { wipeAll, getMeta, getAllItems } from './db.js';

const help = () => console.info(
  '%c[Mela dev]%c Hold + for 1 second (or tap + three times quickly) until the gray line shows "No." → type the PIN → press = (or Enter).\n'
  + 'First time: no PIN needed, press = and the setup screen opens.\n'
  + 'Commands: mela.status()  mela.relock()  mela.reset()',
  'color:#b85c08;font-weight:bold', '',
);

window.mela = {
  help,
  async status() {
    const setUp = Boolean(await getMeta('salt'));
    const records = (await getAllItems()).length;
    console.info(`[Mela dev] PIN set: ${setUp ? 'yes' : 'no (hold +, then press = to set up)'} · saved records: ${records}`);
  },
  relock() {
    window.dispatchEvent(new Event('mela-relock'));
    console.info('[Mela dev] PIN check shown now (normally every 3 minutes).');
  },
  async reset() {
    await wipeAll();
    console.info('[Mela dev] Everything deleted. Reloading…');
    window.location.replace('/');
  },
};

help();
