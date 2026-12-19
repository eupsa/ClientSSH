import { defineConfig } from 'tsup';
export default defineConfig({
  entry: { 'web/index': 'src/web/index.tsx', 'tokens/index': 'src/tokens/index.ts' },
  format: ['esm'], dts: true, clean: true, sourcemap: true, target: 'es2022',
  external: ['react', 'react-dom', 'react-native'],
});
