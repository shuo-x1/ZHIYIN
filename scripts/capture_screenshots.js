import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.join(root, 'docs/screenshots');
await mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const baseUrl = process.env.APP_URL || 'http://127.0.0.1:3000';
const demoResume = `求职意向：AI 应用开发\n\n项目经历\n负责岗位管理平台后端开发，使用 Node.js、Express 和 MySQL 完成接口与数据表设计。\n使用 Docker 和 Linux 部署个人项目，使用 Git 管理代码并参与自动化测试。\n\n说明：以上为截图演示用的测试简历，不对应真实候选人。`;

try {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  const onboarding = page.locator('#onboarding-dialog');
  if (await onboarding.isVisible()) await page.locator('#skip-onboarding').click();
  await page.locator('#resume-editor').fill(demoResume);
  const preferredJob = page.locator('[data-job-id="remoteok-1137808"]');
  const job = await preferredJob.count() ? preferredJob : page.locator('.job-item').first();
  await job.click();
  await page.waitForFunction(() => document.querySelector('#jd-editor').value.length > 100);
  await page.screenshot({ path: path.join(outputDir, '01-workspace.png'), fullPage: true });
  await page.locator('#diagnose-button').click();
  await page.locator('.score-ring').waitFor({ state: 'visible' });
  await page.screenshot({ path: path.join(outputDir, '02-diagnosis.png'), fullPage: true });
  const suggestion = page.locator('[data-apply-suggestion]').first();
  if (await suggestion.count()) {
    await suggestion.click();
    await page.waitForFunction(() => document.querySelector('#version-name').textContent.includes('草稿'));
    await page.screenshot({ path: path.join(outputDir, '03-rewrite.png'), fullPage: true });
  }
  console.log(`截图已保存到 ${outputDir}`);
} finally {
  await browser.close();
}