import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Genera favicon, iconos de la PWA y de iPhone a partir de public/icono.svg:
//   npx pwa-assets-generator
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: { background: '#FF9418' } },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background: '#FF9418' } },
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
  },
  images: ['public/icono.svg'],
});
