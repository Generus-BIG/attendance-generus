import type { KnipConfig } from 'knip'

const config: KnipConfig = {
  entry: [
    'src/main.tsx!',
    'api/**/*.ts!',
    'supabase/functions/*/index.ts!',
    '{api,scripts,src}/**/*.test.mjs',
    'supabase/functions/**/*.test.ts',
    'src/**/*.d.{ts,mts}',
    'src/**/*.browser-test.html',
    'src/features/lupg/recap/presentation/pptx/{capture-fixture,verify-pptx}.mjs',
  ],
  ignore: ['src/components/ui/**', 'src/routeTree.gen.ts'],
}

export default config
