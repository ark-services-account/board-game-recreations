import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './test',
  testMatch: '*.spec.ts',
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  timeout: 70_000,
  use: {
    browserName: 'chromium',
    actionTimeout: 15_000,
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
});
