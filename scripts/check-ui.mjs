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
      DATABASE_URL: process.argv.includes("--with-library")
        ? process.env.DATABASE_URL
        : "",
      DEEPSEEK_API_KEY: "",
      OPENAI_API_KEY: "",
      AUTH_URL: baseURL,
    },
  },
);
let browser;
async function checkUI() {
  const smoke = process.argv.includes("--smoke");
  browser = await chromium.launch({
    channel: process.env.TEST_BROWSER || "chrome",
    headless: true,
    args: ["--disable-gpu"],
  });
  const page = await browser.newPage({ baseURL, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(smoke ? 90000 : 25000);
  for (let n = 0; n < (smoke ? 240 : 45); n++) {
    try {
      if ((await fetch(baseURL + "/login")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  async function measure(view) {
    if (smoke) return;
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
        ((width === 375 && ["login", "solver", "answer"].includes(view)) ||
          (width === 1440 && view === "history"))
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
  assert.equal(await page.locator(".grade select").count(), 0);
  const garden =
    "حديقة مستطيلة طولها 5 م وعرضها 3 م. تركنا فتحة طولها متران للباب. كم مترًا من السياج نحتاج؟";
  const farm = "في مزرعة 8 من الدجاج والأرانب، مجموع أرجلها 22. كم أرنبًا فيها؟";
  async function submit(question) {
    await page.locator("textarea").fill(question);
    await page.locator(".compose .go").click();
  }
  if (smoke) {
    const response = page.waitForResponse((r) =>
      r.url().endsWith("/api/solve"),
    );
    const live = process.argv.includes("--with-library");
    await submit(live ? farm : garden);
    const result = await response;
    assert.equal(result.status(), 200);
    const data = await result.json();
    assert.equal(data.solution.finalAnswer, live ? "3" : "14");
    if (live) {
      assert.ok(data.report.library > 0);
      await page.getByText(/مكتبة كانجارو متصلة/).waitFor();
      console.log(
        "Live farm question",
        data.report.verifiedBy,
        data.report.library,
      );
    }
    await page.locator(".answerBox h2").waitFor();
    assert.equal(
      await page.locator(".answerBox h2").innerText(),
      live ? "3" : "14",
    );
    assert.deepEqual(errors, []);
    console.log("Authenticated /solver and /api/solve OK");
    return;
  }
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
  await page.locator("textarea").fill("مسألة فريدة بلا مفتاح 236879. احسب 2+2");
  await page.locator(".compose .go").click();
  await page.getByText(/لم أجد مفتاح إجابة/).waitFor();
  assert.equal(await page.locator(".answerBox").count(), 0);
  await page.locator("textarea").fill("");

  await page.locator('input[accept=".pdf,.txt"]').setInputFiles({
    name: "مرجع.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(garden),
  });
  await page.getByText("إزالة المراجع").waitFor();
  await submit(garden);
  await page.locator(".answerBox").waitFor();
  await button("إعادة فحص الاتصال").waitFor();
  await page.route(
    "**/api/solve",
    (route) => route.fulfill({ json: { library: 1 } }),
    { times: 1 },
  );
  await button("إعادة فحص الاتصال").click();
  await page.getByText(/مكتبة كانجارو متصلة/).waitFor();
  assert.equal(
    await page
      .locator(".answerBox")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(7, 62, 45)",
  );
  assert.equal(await page.locator(".answerBox h2").innerText(), "14");
  await page.getByText("مُتحقَّق برمجيًا").waitFor();
  await page.getByText("أعد المحاولة بخطوات أبسط").click();
  assert.equal(await page.locator(".answerBox ol li").count(), 3);
  assert.equal(await page.locator(".answerBox h2").innerText(), "14");
  await page.getByText("أعد المحاولة بخطوات أبسط").click();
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
  assert.equal(
    await page.locator(".solution-bar b").innerText(),
    "السؤال رقم 1",
  );
  await button("رجوع لحل سؤال آخر").click();
  await button("إزالة المراجع").waitFor();
  await submit(farm);
  await page.getByText("السؤال رقم 2").waitFor();
  await page.reload();
  await page.locator(".threadPanel .threadRow").first().waitFor();
  assert.equal(await page.locator(".threadPanel .threadRow").count(), 2);
  await page.setViewportSize({ width: 375, height: 812 });
  const search = page.getByRole("searchbox");
  await search.fill("كيف");
  assert.equal(await page.locator(".threadRow").count(), 1);
  await button("تثبيت المحادثة").click();
  await button("إلغاء التثبيت").waitFor();
  await page.reload();
  await button("إلغاء التثبيت").waitFor();
  assert.match(await page.locator(".threadRow").first().innerText(), /حديقة/);
  await measure("history");
  await page.locator(".threadRow").first().click();
  await page.locator(".assistant .katex-display").waitFor();
  assert.equal(
    await page
      .locator(".user")
      .last()
      .innerText()
      .then((text) => text.includes("كيف؟")),
    true,
  );
  await page.getByText("السؤال رقم 1").waitFor();
  assert.equal(await page.locator(".answerBox h2").innerText(), "14");
  await button("مسألة جديدة").click();
  await button("إلغاء التثبيت").click();
  await page
    .locator(".threadCard[data-pinned=true]")
    .waitFor({ state: "hidden" });
  // Use a real stored answer shape with a synthetic image to check IndexedDB Blob restoration.
  const stored = await page.evaluate(
    async () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("kangaroo-solutions");
        req.onsuccess = () => {
          const db = req.result;
          const lookup = db
            .transaction("solutions")
            .objectStore("solutions")
            .get(1);
          lookup.onsuccess = () => resolve(lookup.result.result);
          lookup.onerror = () => reject(lookup.error);
          db.close();
        };
      }),
  );
  stored.report.diagram = "شكل تجريبي لاختبار الحفظ";
  await page.route("**/api/solve", (route) => route.fulfill({ json: stored }), {
    times: 1,
  });
  const testImage = await page.locator(".threadRow").first().screenshot();
  await page.locator('input[accept="image/*"]:not([capture])').setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: testImage,
  });
  await page.locator(".compose img").waitFor();
  await page.locator(".compose .go").click();
  await page.getByText("السؤال رقم 3").waitFor();
  await page.reload();
  await page.locator(".threadPanel .threadRow").first().click();
  await page.getByText("السؤال رقم 3").waitFor();
  await page.locator(".figure img").evaluate((img) => img.decode());
  assert.match(await page.locator(".figure img").getAttribute("src"), /^blob:/);
  await page.getByText("تحليل الشكل والمعطيات").click();
  await page.getByText(stored.report.diagram).waitFor();
  await button("رجوع لحل سؤال آخر").click();
  assert.equal(await page.locator(".compose img").count(), 0);
  await page.locator(".deleteThread").first().click();
  await button("إلغاء").click();
  assert.equal(await page.locator(".threadCard").count(), 3);
  await page.locator(".deleteThread").first().click();
  await button("تأكيد الحذف").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.reload();
  await page.locator(".threadCard").first().waitFor();
  assert.equal(await page.locator(".threadCard").count(), 2);
  // Turn the older fixture into a legacy answer and confirm that it cannot be displayed.
  const deleted = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("kangaroo-solutions");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("solutions", "readwrite");
        const store = tx.objectStore("solutions");
        const removed = store.get(3);
        const legacy = store.get(1);
        legacy.onsuccess = () => {
          legacy.result.result.report.method = "review";
          store.put(legacy.result);
        };
        tx.oncomplete = () => resolve(removed.result === undefined);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  });
  assert.equal(deleted, true);
  await page.locator(".threadRow").filter({ hasText: "حديقة" }).click();
  await page.getByText(/لم يثبت الحل المحفوظ/).waitFor();
  assert.equal(await page.locator(".answerBox").count(), 0);
  assert.equal(await page.locator("textarea").inputValue(), garden);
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
}
try {
  await checkUI();
} finally {
  await browser?.close();
  server.kill();
}
