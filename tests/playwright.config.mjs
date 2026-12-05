// Testes de navegador do PhotoView. Rodar: cd tests && npm ci && npx playwright test
// Localmente usa o Google Chrome instalado; no GitHub Actions usa o Chromium do Playwright.
import { defineConfig } from "@playwright/test";

const CI = !!process.env.CI, PORTA = 8790;
export default defineConfig({
  testDir: "./specs",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: CI ? 1 : 0,
  workers: CI ? 2 : 4,
  globalSetup: "./fotos/gerar-fotos.mjs",
  reporter: CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORTA}`,
    channel: CI ? undefined : "chrome",
    timezoneId: "America/Sao_Paulo",
    locale: "pt-BR",
    viewport: { width: 1400, height: 900 },
    serviceWorkers: "block",
    trace: "retain-on-failure",
    /* várias janelas sem tela ao mesmo tempo: sem isso o Chrome considera a janela "escondida", desacelera o
       desenho e a gravação de vídeo (canvas) fica sem quadros */
    launchOptions: { args: ["--disable-features=CalculateNativeWinOcclusion", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows"] },
  },
  webServer: { command: `node serve.mjs ${PORTA}`, url: `http://127.0.0.1:${PORTA}/index.html`, reuseExistingServer: !CI },
});
