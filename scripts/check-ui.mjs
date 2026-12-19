import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import { join } from "node:path";
import { tmpdir } from "node:os";
const socket = createServer().listen(0, "127.0.0.1");
await once(socket, "listening");
const port = String(socket.address().port);
socket.close();
await once(socket, "close");
const code = randomUUID();
const baseURL = "http://127.0.0.1:" + port;
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      ACCESS_CODE: code,
      AUTH_SECRET: randomUUID(),
      DATABASE_URL: "",
      DEEPSEEK_API_KEY: "",
      OPENAI_API_KEY: "",
      AUTH_URL: baseURL,
    },
  },
);
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.TEST_BROWSER || "chrome",
    headless: true,
    args: ["--disable-gpu"],
  });
  const page = await browser.newPage({ baseURL, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(25000);
  for (let n = 0; n < 45; n++) {
    try {
      if ((await fetch(baseURL + "/login")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  async function measure(view) {
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [
      [320, 640],
      [375, 812],
      [430, 932],
      [768, 1024],
      [844, 390],
      [1024, 768],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      const extra = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert.ok(extra < 2, view + " " + width + " overflow " + extra);
      if (
        process.env.UI_SCREENSHOTS &&
        width === 375 &&
        ["login", "solver", "answer"].includes(view)
      )
        await page.screenshot({
          path: join(tmpdir(), "kg-" + view + width + ".png"),
          timeout: 25000,
          fullPage: true,
        });
    }
    console.log(view, "7 sizes OK");
  }
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto("/solver");
  await page.waitForSelector("#code");
  await measure("login");
  await page.locator("#code").fill(code);
  await button("دخول المنصة").click();
  await page.waitForURL("**/solver");
  await page.locator("textarea").waitFor();
  await measure("solver");
  await page.locator(".grade select").selectOption({ index: 2 });
  const puzzle = "احسب مساحة مربع طول ضلعه ٧ سم";
  await page.locator("textarea").fill(puzzle);
  let release;
  const waitForCancel = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/solve",
    async (route) => {
      await waitForCancel;
      await route.abort().catch(() => {});
    },
    { times: 1 },
  );
  await page.locator(".compose .go").click();
  await page.locator(".processing .spinner").waitFor();
  await button("إيقاف").click();
  release();
  await page.locator(".processing").waitFor({ state: "hidden" });
  assert.equal(await page.locator("textarea").inputValue(), puzzle);
  await page.locator("textarea").fill("");

  await page.locator('input[accept=".pdf,.txt"]').setInputFiles({
    name: "مرجع.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      await page.locator(".samples button span").first().innerText(),
    ),
  });
  await page.getByText("إزالة المراجع").waitFor();
  await page.locator(".samples button").first().click();
  await page.locator(".answerBox").waitFor();
  assert.equal(
    await page
      .locator(".answerBox")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(7, 62, 45)",
  );
  assert.equal(await page.locator(".answerBox h2").innerText(), "14");
  assert.match(await page.locator(".refs").innerText(), /مرجع.txt/);
  await button("التالي").click();
  await page
    .locator(".reveal")
    .getByText(/الخطوة 2/)
    .waitFor();
  await measure("answer");
  await page.route("**/api/solve/chat", (route) =>
    route.fulfill({ json: { answer: "نصف $\\frac{1}{2}$ ثم $$x^2$$" } }),
  );
  await page.locator("textarea").fill("كيف؟");
  await page.locator(".compose .go").click();
  await page.locator(".assistant .katex-display").waitFor();
  assert.equal(await page.locator(".assistant .katex").count(), 2);
  await button("مسألة جديدة").click();
  await page.locator(".samples").waitFor();
  await page.getByRole("link", { name: "التدريب" }).click();
  await page.getByRole("button", { name: /7–8/ }).click();
  await page.locator(".entry").fill("٩٩٩");
  await button("تحقق").click();
  await button("تدرّب على نفس المهارة").waitFor();
  await measure("practice");
  await page.reload();
  await button("تدرّب على نفس المهارة").click();
  assert.equal(
    await page
      .getByRole("button", { name: /7–8/ })
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await page.locator(".entry").inputValue(), "");
  page.on("dialog", (d) => d.accept());
  await button("تسليم الإجابات").click();
  await button("جلسة جديدة").click();
  await page.getByRole("link", { name: "الاختبار" }).click();
  await button("ابدأ الاختبار").click();
  await page.locator(".entry").fill("٣٤");
  await page.reload();
  assert.equal(await page.locator(".entry").inputValue(), "٣٤");
  await measure("exam");
  await button("تسليم الإجابات").click();
  await page.getByText(/النتيجة 1 من 24/).waitFor();
  await button("جلسة جديدة").click();
  await button("ابدأ الاختبار").waitFor();
  await button("تسجيل الخروج").click();
  await page.waitForURL("**/login");
  assert.deepEqual(errors, []);
  console.log(
    "Authentication, reference match, step playback, progress, exam and logout OK",
  );
} finally {
  await browser?.close();
  server.kill();
}
