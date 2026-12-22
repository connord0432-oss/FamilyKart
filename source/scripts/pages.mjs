// Builds the website into the top of the repository and into docs/, so GitHub Pages works
// whichever of the two folders it is set to serve.
import { execSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('..', import.meta.url));
const top = fileURLToPath(new URL('../..', import.meta.url));

execSync('npx vite build --outDir ../docs --emptyOutDir', { cwd: source, stdio: 'inherit' });
rmSync(`${top}assets`, { recursive: true, force: true });
cpSync(`${top}docs`, top, { recursive: true });
