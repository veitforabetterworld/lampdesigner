/**
 * pm2-Prozess einer lampdesigner-Instanz. Name (<INSTANCE>-api), Port, Pfade und Env kommen aus der Instanz-Datei
 * /etc/veit/<instanz>/instance.env (veit-framework/scripts/deploy/ecosystem.cjs); release.sh setzt VEIT_INSTANCE_FILE.
 * Geheimnisse liest Node selbst per --env-file (STATE_DIR/env, dann die Instanz-Datei), den Hauptschlüssel die API aus
 * STATE_DIR/keys/master.key.
 *
 * Lokal ausprobieren:
 *   VEIT_INSTANCE_FILE=./instance.env VEIT_RELEASE_DIR=$PWD pm2 start deploy/ecosystem.config.cjs
 */
const { instanceEcosystem } = require('../veit-framework/scripts/deploy/ecosystem.cjs');

module.exports = instanceEcosystem({
  apps: [
    // HTTP-API (Web-App) auf PORT_API, nur 127.0.0.1; das STL entsteht hier, darum etwas mehr Speicher.
    { role: 'api', cwd: 'apps/api', script: 'dist/index.js', port: 'PORT_API', max_memory_restart: '600M' },
  ],
});
