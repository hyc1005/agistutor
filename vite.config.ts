import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE ?? (process.env.GITHUB_ACTIONS ? '/agistutor/' : '/'),
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-three', test: /node_modules[\\/]three/ },
            { name: 'vendor-maplibre', test: /node_modules[\\/]maplibre-gl/ },
            { name: 'vendor-geo', test: /node_modules[\\/](d3-geo|d3-geo-projection|topojson-client|@turf)/ },
            { name: 'vendor-ui', test: /node_modules[\\/](@base-ui|motion|framer-motion|sonner|@radix-ui)/ },
          ],
        },
      },
    },
  },
});
