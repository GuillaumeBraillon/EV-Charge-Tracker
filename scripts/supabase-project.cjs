#!/usr/bin/env node
/**
 * Vérifie ou change le projet Supabase distant lié à ce dossier.
 * Script identique dans tous les projets : seule la config du package.json change.
 *
 * Config (package.json) :
 *   "supabase": {
 *     "default": "prod",
 *     "projects": { "prod": { "ref": "<project-ref>", "name": "<nom>" } }
 *   }
 *   Ajouter "linkable": false à un projet pour interdire de lier le dossier dessus.
 *
 * Usage :
 *   node scripts/supabase-project.cjs check [env]  → échoue si le dossier n'est pas lié à <env>
 *   node scripts/supabase-project.cjs link  [env]  → supabase link --project-ref <ref de env>
 *   (env omis = "default")
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const cfg = pkg.supabase;
const run = (process.env.npm_config_user_agent || "").startsWith("pnpm") ? "pnpm" : "npm run";

function fail(msg) {
  console.error(`❌ ${msg}`);
  process.exit(1);
}

if (!cfg || !cfg.projects || !cfg.default) {
  fail('Champ "supabase" absent ou incomplet dans package.json.');
}

const [action = "check", envArg] = process.argv.slice(2);
const env = envArg || cfg.default;
const target = cfg.projects[env];
if (!target) {
  fail(`Environnement "${env}" inconnu. Disponibles : ${Object.keys(cfg.projects).join(", ")}`);
}

const refFile = path.join(root, "supabase", ".temp", "project-ref");
const linkedRef = () => (fs.existsSync(refFile) ? fs.readFileSync(refFile, "utf8").trim() : null);
const describe = (ref) => {
  const hit = Object.entries(cfg.projects).find(([, p]) => p.ref === ref);
  return hit ? `${hit[1].name} [${hit[0]}] (${ref})` : `projet inconnu (${ref})`;
};

function check() {
  const ref = linkedRef();
  if (!ref) fail(`Dossier non lié à Supabase. Lance : ${run} supabase:link${env === cfg.default ? "" : `:${env}`}`);
  if (ref !== target.ref) {
    fail(
      `Lié à ${describe(ref)}, attendu : ${target.name} [${env}] (${target.ref}).\n` +
        `   Lance : ${run} supabase:link${env === cfg.default ? "" : `:${env}`}`
    );
  }
  console.log(`✅ Lié à ${describe(ref)}`);
}

if (action === "check") {
  check();
} else if (action === "link") {
  if (target.linkable === false) {
    fail(`${target.name} [${env}] ne doit jamais être lié à ce dossier ("linkable": false dans package.json).`);
  }
  console.log(`🔗 Liaison à ${target.name} [${env}] (${target.ref})…`);
  const res = spawnSync("supabase", ["link", "--project-ref", target.ref], { cwd: root, stdio: "inherit" });
  if (res.error) fail(`Impossible de lancer la CLI supabase : ${res.error.message}`);
  if (res.status !== 0) process.exit(res.status);
  check();
} else {
  fail(`Action "${action}" inconnue (check | link).`);
}
