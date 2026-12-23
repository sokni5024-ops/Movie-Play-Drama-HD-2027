import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const openpgpNodeEntry = path.join(rootDir, 'node_modules', 'openpgp', 'dist', 'node', 'openpgp.mjs');

const virtualEntry = `
import '@protontech/crypto/polyfill';
import {
  MemoryCache,
  NodeType,
  OpenPGPCryptoWithCryptoProxy,
  ProtonDriveClient,
} from '@protontech/drive-sdk';
import { CryptoProxy } from '@protontech/crypto';
import { Api } from '@protontech/crypto/proxy/endpoint/api.ts';
import { computeKeyPassword, generateKeySalt, getSrp } from '@protontech/crypto/srp';

let initialized = false;
export function initProtonCrypto() {
  if (!initialized) {
    CryptoProxy.setEndpoint(new Api());
    initialized = true;
  }
}

export {
  MemoryCache,
  NodeType,
  OpenPGPCryptoWithCryptoProxy,
  ProtonDriveClient,
  CryptoProxy,
  computeKeyPassword,
  generateKeySalt,
  getSrp,
};
`;

const openpgpNodeAliasPlugin = {
  name: 'openpgp-node-alias',
  setup(build) {
    build.onResolve({ filter: /^openpgp\/lightweight$/ }, () => ({
      path: openpgpNodeEntry,
    }));
  },
};

await esbuild.build({
  stdin: {
    contents: virtualEntry,
    resolveDir: rootDir,
    sourcefile: 'proton-sdk-entry.ts',
    loader: 'ts',
  },
  bundle: true,
  minify: true,
  format: 'esm',
  platform: 'node',
  target: ['node20'],
  outfile: path.join(rootDir, 'src', 'server', 'protonSdkBundle.mjs'),
  banner: {
    js: "import { createRequire as __mpdCreateRequire } from 'node:module'; const require = __mpdCreateRequire(import.meta.url);",
  },
  plugins: [openpgpNodeAliasPlugin],
  logLevel: 'info',
});
