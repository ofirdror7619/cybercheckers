import { defineConfig } from 'vite'
import { he } from './src/i18n/he-IL.ts'

// The initial loading and no-script messages must work before the app can run.
export default defineConfig({
  plugins: [
    {
      name: 'startup-language',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) =>
          html.replace('<!--loading-->', he.loading).replace('<!--no-script-->', he.noScript),
      },
    },
  ],
})
