/**
 * 0.47 : robot des écrans sur des progressions SIMULÉES (tests/outils/simulateur.mjs, variable
 * SIM_SORTIE). Pour chaque sauvegarde d'un dossier : l'application s'ouvre dessus, visite les 6 entrées
 * du menu et chaque carte de leurs pages, la séance du jour, les onglets de la leçon en cours, les
 * tables et les révisions. Signale les erreurs JavaScript, les écrans sans titre et les textes
 * parasites (undefined, NaN, null, [object).
 *
 * Usage : xvfb-run -a node scripts/verifier-sauvegardes.cjs <dossier>
 */
const { _electron } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');

const racine = path.join(__dirname, '..');
const INTERDITS = /\bundefined\b|\bNaN\b|\bnull\b|\[object /;

(async () => {
  const dossier = process.argv[2];
  const fichiers = fs.readdirSync(dossier).filter((f) => f.endsWith('.json')).sort();
  const problemes = [];
  let ecrans = 0;
  const dialogues = new Set();
  for (const f of fichiers) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sim-'));
    fs.copyFileSync(path.join(dossier, f), path.join(dir, 'progression.json'));
    const app = await _electron.launch({ args: [racine, '--no-sandbox', `--user-data-dir=${dir}`], executablePath: path.join(racine, 'node_modules/electron/dist/electron') });
    const w = await app.firstWindow();
    await w.setViewportSize({ width: 1280, height: 900 });
    w.on("pageerror", (e) => problemes.push(`${f} : erreur JS : ${e.message} @ ${(e.stack ?? "").split("\n").slice(1, 3).join(" | ").replace(/file:[^ )]*\/src\//g, "")}`));
    w.on('dialog', (dlg) => dlg.dismiss().catch(() => {}));
    await w.waitForSelector('#navigation button');
    // Les fenêtres (avis, annonces) : leur texte est contrôlé aussi, puis on les ferme.
    const fermerDialogues = async (ou) => {
      const textes = await w.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => { const t = d.innerText; d.close(); return t; }));
      for (const t of textes) {
        const m = t.match(new RegExp(`.{0,50}(${INTERDITS.source}).{0,40}`));
        if (m) problemes.push(`${f} · fenêtre (${ou}) : texte parasite « ${m[0].replace(/\s+/g, ' ')} »`);
        if (!dialogues.has(t.slice(0, 80))) { dialogues.add(t.slice(0, 80)); console.log(`   fenêtre : ${t.replace(/\s+/g, ' ').slice(0, 140)}`); }
      }
    };
    const controler = async (ou) => {
      await w.waitForTimeout(250);
      await fermerDialogues(ou);
      ecrans += 1;
      const r = await w.evaluate(() => ({ texte: document.querySelector('main')?.innerText ?? '', h1: document.querySelector('#ecran h1')?.textContent ?? '' }));
      const m = r.texte.match(new RegExp(`.{0,50}(${INTERDITS.source}).{0,40}`));
      if (m) problemes.push(`${f} · ${ou} : texte parasite « ${m[0].replace(/\s+/g, ' ')} »`);
      if (!r.h1) problemes.push(`${f} · ${ou} : pas de titre`);
    };
    const aller = (...args) => w.evaluate((a) => document.dispatchEvent(new CustomEvent('soroban:aller', { detail: a })), args);
    await fermerDialogues('ouverture');
    for (const id of ['seance', 'apprendre', 'entrainer', 'mesurer', 'progression', 'reglages']) {
      await w.evaluate((x) => document.querySelector(`#navigation button[data-id="${x}"]`)?.click(), id);
      await controler(`menu ${id}`);
      const nb = await w.$$eval('#ecran .carte-hub', (x) => x.length);
      for (let i = 0; i < nb; i++) {
        await w.evaluate((x) => document.querySelector(`#navigation button[data-id="${x}"]`)?.click(), id);
        await w.waitForTimeout(120);
        const titre = await w.$eval(`#ecran .carte-hub >> nth=${i}`, (x) => x.querySelector('strong')?.textContent ?? '?');
        await fermerDialogues(`${id} › ${titre}`);
        await w.click(`#ecran .carte-hub >> nth=${i}`);
        await controler(`${id} › ${titre}`);
      }
    }
    // La séance du jour : la commencer, puis ouvrir son premier point.
    await w.evaluate(() => document.querySelector('#navigation button[data-id="seance"]')?.click());
    await w.waitForTimeout(300);
    const commencee = await w.evaluate(() => { const b = [...document.querySelectorAll('main button')].find((x) => /Commencer|Reprendre/.test(x.textContent)); b?.click(); return !!b; });
    if (commencee) await controler('séance commencée');
    // La leçon en cours, onglet par onglet.
    const lecon = await w.evaluate(async () => (await import('./modules/lecons.js')).prochainSousPalier()?.id ?? null);
    if (lecon) for (const onglet of ['comprendre', 'reconnaitre', 'entrainement', 'test']) { await aller('lecons', { sousPalier: lecon, onglet }); await controler(`leçon ${lecon} · ${onglet}`); }
    for (const [m, p, nom] of [['drills', { section: 'tables' }, 'tables'], ['drills', { tables: 'retenir' }, 'retenir'], ['revisions', {}, 'révisions'], ['progression', {}, 'progression'], ['lecons', {}, 'liste des leçons']]) { await aller(m, p); await controler(nom); }
    await app.close();
    console.log(`${f} : vu`);
  }
  console.log(`${ecrans} écrans contrôlés sur ${fichiers.length} progressions simulées.`);
  console.log(problemes.length ? [...new Set(problemes)].join('\n') : 'Aucun problème.');
  process.exit(problemes.length ? 1 : 0);
})();
