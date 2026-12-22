import { expect, type Locator, type Page, test } from "@playwright/test";

const runtimeErrors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  runtimeErrors.set(page, errors);
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`page: ${error.message}`));
});

test.afterEach(async ({ page }) => {
  expect(runtimeErrors.get(page) ?? [], "browser runtime errors").toEqual([]);
});

async function actionNamed(page: Page, name: RegExp): Promise<Locator> {
  return page
    .getByRole("button", { name })
    .or(page.getByRole("link", { name }))
    .first();
}

async function chooseControl(
  page: Page,
  label: RegExp,
  optionName: RegExp,
  optionValue: string,
): Promise<void> {
  const select = page.getByLabel(label);

  if ((await select.count()) > 0 && (await select.first().evaluate((node) => node.tagName)) === "SELECT") {
    await select.first().selectOption(optionValue);
    return;
  }

  const radio = page.getByRole("radio", { name: optionName });
  if ((await radio.count()) > 0) {
    await radio.first().check();
    return;
  }

  await page.getByRole("button", { name: optionName }).first().click();
}

async function resetMock(page: Page): Promise<void> {
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
}

async function openProposal(page: Page) {
  await page.getByRole("link", { name: /^(?:모임 제안|PROPOSE)$/i }).click();
}

async function expectAboveDock(page: Page, action: Locator) {
  await expect(action).toBeInViewport();
  const dock = page.getByRole("navigation", { name: "Primary navigation" });
  const [button, nav] = await Promise.all([action.boundingBox(), dock.boundingBox()]);
  if (!button || !nav) throw new Error("Expected an action and bottom navigation");
  expect(button.y + button.height).toBeLessThanOrEqual(nav.y);
}

async function advanceToCost(
  page: Page,
  options: { title?: string; categoryName?: RegExp; categoryValue?: string } = {},
): Promise<void> {
  const title = options.title ?? "한강 건축 산책";
  const categoryName = options.categoryName ?? /^FIELD[ _]TRIP$/i;
  const categoryValue = options.categoryValue ?? "FIELD_TRIP";
  await page.getByLabel(/^TITLE/i).fill(title);
  await chooseControl(page, /^CATEGORY/i, categoryName, categoryValue);
  await (await actionNamed(page, /^NEXT$/i)).click();

  await page.getByLabel(/^DATE/i).fill("2026-08-29");
  await page.getByLabel(/^START TIME/i).fill("14:00");
  await page.getByLabel(/^PLACE/i).fill("뚝섬한강공원");
  await (await actionNamed(page, /^NEXT$/i)).click();

  await page.getByLabel(/^CAPACITY/i).fill("8");
  await (await actionNamed(page, /^NEXT$/i)).click();
}

test.describe("Phase 1–3 critical journeys", () => {
  test("HOME → Gathering Detail → JOIN → MY Upcoming", async ({ page }) => {
    await resetMock(page);

    await expect(page.getByText("OMNIVORE", { exact: false }).first()).toBeVisible();

    await page
      .getByRole("link", { name: /리움 전시 같이 보기/ })
      .first()
      .click();

    await expect(page).toHaveURL(/\/program\/program-gathering-028$/);
    await expect(page.getByRole("heading", { name: /리움 전시 같이 보기/ })).toBeVisible();
    await expect(page.getByText("리움미술관", { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/06\s*\/\s*08/).first()).toBeVisible();
    await expect(page.getByText("TICKET", { exact: true })).toBeVisible();
    await expect(page.getByText("COST", { exact: true })).toHaveCount(0);

    const join = await actionNamed(page, /^JOIN(?:\s+GATHERING)?(?:\s*→)?$/i);
    await expect(join).toBeVisible();
    await expectAboveDock(page, join);
    await join.click();

    const confirmJoin = page.getByRole("button", { name: /^CONFIRM JOIN$/i });
    await expect(confirmJoin).toBeVisible();
    await confirmJoin.click();

    await expect(page).toHaveURL(/\/my\?joined=/);
    await expect(page.getByRole("heading", { name: /^MY$/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: "내 참여 일정" })).toBeVisible();
    await expect(page.getByText("리움 전시 같이 보기", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: "알림", exact: true }).click();
    await expect(page.getByRole("heading", { name: "알림", exact: true })).toBeVisible();
    await page.getByRole("link", { name: /공지.*리움 전시 같이 보기/ }).click();
    await expect(page).toHaveURL(/tab=talk&message=message-exhibition-notice/);
    await expect(page.locator("#message-message-exhibition-notice")).toBeFocused();
    await page.getByRole("link", { name: "OMNIVORE ARCHITECT 홈" }).click();
    const mine = page.getByRole("region", { name: "내 일정", exact: true });
    await expect(mine.getByRole("heading", { name: "리움 전시 같이 보기" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "리움 전시 같이 보기" })).toHaveCount(1);
    await mine.getByRole("link", { name: /내 캘린더/ }).click();
    await expect(page).toHaveURL(/programs\?view=calendar.*scope=mine.*date=2026-08-22/);
    await expect(page.getByRole("region", { name: "22 AUG" }).getByText("리움 전시 같이 보기")).toBeVisible();
  });

  test("shared dock, profile, and proposal stay reachable across screen sizes", async ({ page }) => {
    const width = page.viewportSize()!.width;
    await resetMock(page);

    const dock = page.getByRole("navigation", { name: "Primary navigation" });
    await expect(dock).toHaveCount(1);
    const bounds = await dock.boundingBox();
    if (!bounds) throw new Error("Expected bottom navigation");
    expect(bounds.x + bounds.width / 2).toBeCloseTo(width / 2, 0);
    expect(bounds.y + bounds.height).toBeCloseTo(page.viewportSize()!.height - 10, 0);
    await expect(dock.getByRole("link")).toHaveText(["홈", "탐색"]);
    await expect(dock.getByRole("link", { name: "홈", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("link", { name: "MY 프로필" })).toBeVisible();
    const header = page.getByRole("banner");
    const propose = header.getByRole("link", { name: "모임 제안" });
    const notifications = header.getByRole("link", { name: "알림", exact: true });
    await expect(propose).toBeVisible();
    await expect(notifications).toBeVisible();
    const [proposeBounds, notificationBounds] = await Promise.all([propose.boundingBox(), notifications.boundingBox()]);
    if (!proposeBounds || !notificationBounds) throw new Error("Expected both header actions to have a touch target");
    for (const { width, height } of [proposeBounds, notificationBounds]) {
      expect(width).toBeGreaterThanOrEqual(44);
      expect(height).toBeGreaterThanOrEqual(44);
    }
    expect(notificationBounds.x).toBeGreaterThan(proposeBounds.x + proposeBounds.width);
    expect(notificationBounds.y).toBe(proposeBounds.y);
    await expect(page.getByRole("heading", { name: "NEXT", exact: true })).toBeInViewport();

    await page.getByRole("link", { name: "MY 프로필" }).click();
    await page.getByLabel("Open site menu").click();
    const menu = page.getByRole("navigation", { name: "Secondary navigation" });
    await expect(menu.getByRole("link", { name: /MEMBERS/ })).toBeVisible();
    await expect(menu.getByRole("button", { name: /LOGOUT/ })).toBeVisible();
    await dock.getByRole("link", { name: "탐색", exact: true }).click();
    await expect(page.getByRole("heading", { name: "22 AUG 2026" })).toBeVisible();
    await page.getByRole("link", { name: "GATHERING", exact: true }).click();
    await page.getByRole("link", { name: "WORKSHOP", exact: true }).click();
    await expect(page.getByRole("link", { name: /작은 목재 오브젝트 만들기/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.setViewportSize({ width: 320, height: 690 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

    await page.getByRole("link", { name: "캘린더", exact: true }).click();
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByRole("link", { name: "WORKSHOP", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(dock.getByRole("link", { name: "탐색" })).toHaveAttribute("aria-current", "page");
    await page.getByRole("link", { name: "OMNIVORE ARCHITECT 홈" }).click();
    await expect(page.getByRole("heading", { name: "내 일정", exact: true })).toBeVisible();
  });

  test("HOME keeps a consistent type scale and visible next event", async ({ page }) => {
    await resetMock(page);
    const currentWidth = page.viewportSize()?.width ?? 390;
    const sizesAtWidth = new Map<number, { mark: number; next: number }>();
    const openSection = page.getByRole("region", { name: "OPEN", exact: true });
    const recordsSection = page.getByRole("region", { name: "FROM OMNIVORE", exact: true });
    for (const width of new Set([320, currentWidth, 759, 760])) {
      await page.setViewportSize({ width, height: 690 });
      await expect(page.getByRole("heading", { name: "NEXT", exact: true })).toBeInViewport();
      const [openBounds, recordBounds] = await Promise.all([openSection.boundingBox(), recordsSection.boundingBox()]);
      if (!openBounds || !recordBounds) throw new Error("Expected both Home sections to have a layout");
      expect(recordBounds.y).toBeGreaterThan(openBounds.y + openBounds.height);
      expect(recordBounds.x).toBeCloseTo(openBounds.x, 0);
      expect(recordBounds.width).toBeCloseTo(openBounds.width, 0);
      const nextSection = page.getByRole("region", { name: "NEXT", exact: true });
      const openCover = await openSection.locator(".oa-program-cover").first().boundingBox();
      if (!openCover) throw new Error("Expected an OPEN cover");
      for (const [section, label] of [
        [nextSection, "READING"], [openSection, "EXHIBITION"],
        [openSection, "WORKSHOP"], [recordsSection, "RECORD / 027"],
      ] as const) {
        const row = section.getByRole("link", { name: new RegExp(label) });
        const cover = row.locator(".oa-program-cover");
        await expect(cover).toHaveText(label);
        const [tile, title, logistics] = await Promise.all([
          cover.boundingBox(),
          row.getByRole("heading").boundingBox(),
          row.locator(section === recordsSection ? ".oa-item-side" : ".oa-item-logistics").boundingBox(),
        ]);
        if (!tile || !title || !logistics) throw new Error(`Missing row content: ${label}`);
        expect(tile.width).toBeCloseTo(tile.height, 0);
        expect(tile.width).toBeCloseTo(openCover.width, 0);
        expect(tile.x).toBeCloseTo(openCover.x, 0);
        expect(title.x).toBeGreaterThan(tile.x + tile.width);
        expect(logistics.x).toBeCloseTo(title.x, 0);
        if (section !== recordsSection) expect(logistics.y - title.y - title.height).toBeLessThanOrEqual(8);
        expect(logistics.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
      }
      const typeSizes = await page.locator(".oa-page--home").evaluate((home) => {
        const readSize = (selector: string) => {
          const item = home.querySelector(selector);
          if (!item) throw new Error(`Expected Home selector ${selector}`);
          return Number.parseFloat(getComputedStyle(item).fontSize);
        };
        return {
          mark: readSize(".oa-particle-wordmark"),
          next: readSize(".oa-home-next .oa-item-title"),
          open: readSize(".oa-home-open .oa-item-title"),
          record: readSize(".oa-home-records h3"),
          gutter: parseFloat(getComputedStyle(home).paddingInlineStart),
          rowPadding: parseFloat(getComputedStyle(home.querySelector(".oa-home-open .oa-editorial-link")!).paddingBlockStart),
          width: document.documentElement.scrollWidth,
        };
      });
      expect(typeSizes.width).toBe(width);
      expect(typeSizes.open).toBe(typeSizes.record);
      expect(typeSizes.next).toBeGreaterThan(typeSizes.open);
      expect(typeSizes.mark).toBeGreaterThan(typeSizes.next);
      if (width <= 430) {
        expect(typeSizes.open).toBe(17);
        expect(typeSizes.next).toBe(20);
        expect(typeSizes.mark).toBeLessThanOrEqual(33);
        expect(typeSizes.gutter).toBeGreaterThanOrEqual(20);
        expect(typeSizes.rowPadding).toBeGreaterThanOrEqual(20);
      }
      sizesAtWidth.set(width, { mark: typeSizes.mark, next: typeSizes.next });
    }
    const compact = sizesAtWidth.get(759);
    const expanded = sizesAtWidth.get(760);
    if (!compact || !expanded) throw new Error("Expected Home measurements around the layout breakpoint");
    expect(Math.abs(compact.mark - expanded.mark)).toBeLessThan(1);
    expect(Math.abs(compact.next - expanded.next)).toBeLessThan(1);
  });

  test("HOME, Explore and Calendar share the ordinary program row rhythm", async ({ page }) => {
    const currentWidth = page.viewportSize()?.width ?? 390;
    const measureRow = async (row: Locator) => {
      await expect(row).toBeVisible();
      return row.evaluate((link) => {
        const title = link.querySelector(".oa-item-title");
        const logistics = link.querySelector(".oa-item-logistics");
        if (!title || !logistics) throw new Error("Expected the shared program title and logistics");
        const titleStyle = getComputedStyle(title);
        const { x, width } = link.getBoundingClientRect();
        return {
          x,
          width,
          coverWidth: link.querySelector(".oa-program-cover")!.getBoundingClientRect().width,
          textInset: title.getBoundingClientRect().x - x,
          fontSize: titleStyle.fontSize,
          fontWeight: titleStyle.fontWeight,
          lineHeight: titleStyle.lineHeight,
          letterSpacing: titleStyle.letterSpacing,
          rowPadding: getComputedStyle(link).paddingBlock,
          logisticsSize: getComputedStyle(logistics).fontSize,
        };
      });
    };
    const name = /리움 전시 같이 보기/;
    const widths = new Set([320, currentWidth, 759, 760]);
    const homeRows = new Map<number, Awaited<ReturnType<typeof measureRow>>>();

    await resetMock(page);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 });
      homeRows.set(width, await measureRow(page.getByRole("region", { name: "OPEN", exact: true }).getByRole("link", { name })));
    }

    await page.getByRole("link", { name: "탐색", exact: true }).click();
    const day = page.getByRole("region", { name: "22 AUG 2026" });
    const row = day.getByRole("link", { name });
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 });
      expect(await measureRow(row)).toEqual(homeRows.get(width));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await expect(day.getByRole("heading", { name: "22 AUG 2026" })).toBeVisible();
    await expect(row.locator(".oa-item-date")).toHaveClass(/oa-visually-hidden/);
    await page.goto("/calendar?month=2026-08&date=2026-08-22");
    const agendaRow = page.getByRole("region", { name: "22 AUG", exact: true }).getByRole("link", { name });
    for (const width of widths) {
      await page.setViewportSize({ width, height: 850 });
      expect(await measureRow(agendaRow)).toEqual(homeRows.get(width));
    }
  });

  test("MY promotes operations for the dev admin identity only", async ({ page }) => {
    await resetMock(page);
    const operations = page.getByRole("region", { name: "운영진 도구" });
    await page.goto("/my");
    await expect(page.getByRole("heading", { name: "HOSTING", exact: true })).toBeVisible();
    await expect(operations).toHaveCount(0);
    await page.goto("/admin?view=conversations");
    await expect(page.getByRole("heading", { name: /ADMIN\s*ONLY/ })).toBeVisible();

    await page.getByRole("link", { name: /ADMIN LOGIN/ }).click();
    await page.getByRole("button", { name: /CONTINUE AS ADMIN/ }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/my");
    await expect(operations.getByRole("link")).toHaveText([
      /운영 대시보드/, /제안 승인/, /프로그램 관리/, /멤버 승인·관리/, /대화 관리/, /기록 관리/, /페이지 콘텐츠/,
    ]);
    await operations.getByRole("link", { name: "대화 관리", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\?view=conversations$/);
    await expect(page.getByRole("heading", { name: "CONVERSATIONS", exact: true })).toBeVisible();

    await page.goto("/login");
    await page.getByRole("button", { name: /CONTINUE AS MEMBER/ }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/my");
    await expect(page.getByRole("heading", { name: "HOSTING", exact: true })).toBeVisible();
    await expect(operations).toHaveCount(0);
  });

  test("mobile profile fields and compressed avatar persist across reload", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await resetMock(page);
    const profileLink = page.getByRole("link", { name: "MY 프로필" });
    await expect(profileLink.locator("svg")).toBeVisible();
    await profileLink.click();
    await expect(page.getByRole("heading", { name: "내 참여 일정" })).toBeVisible();
    await page.getByRole("navigation", { name: "MY 보기" }).getByRole("link", { name: "프로필" }).click();
    await expect(page).toHaveURL(/\/my\?view=profile$/);
    await page.getByLabel(/^이름$/).fill("지은");
    await page.getByLabel(/^성/).fill("김");
    await page.getByLabel(/^소개/).fill("건축과 동네를 기록합니다.");
    await page.getByLabel(/^소셜 ID/).fill("@oa_test");
    await page.getByRole("button", { name: "프로필 저장" }).click();
    await expect(page.getByText("프로필을 저장했습니다.", { exact: true })).toBeVisible();

    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 400;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable");
      context.fillStyle = "#315348";
      context.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    await page.getByLabel("사진 추가").setInputFiles({ name: "avatar.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    await expect(page.getByText("프로필 사진을 저장했습니다.", { exact: true })).toBeVisible();
    const avatar = profileLink.locator("img");
    await expect(avatar).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
    await expect.poll(() => avatar.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual([256, 256]);

    await page.reload();
    await expect(page.getByLabel(/^이름$/)).toHaveValue("지은");
    await expect(page.getByLabel(/^성/)).toHaveValue("김");
    await expect(page.getByLabel(/^소셜 ID/)).toHaveValue("@oa_test");
    await expect(avatar).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
    await page.getByLabel("사진 변경").setInputFiles({ name: "invalid.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
    await expect(page.getByText(/이미지를 열 수 없습니다/)).toBeVisible();
    await expect(avatar).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
  });

  test("MY keeps one private review for an ended program in the month list", async ({ page }) => {
    await resetMock(page);
    await page.goto("/program/program-gathering-028");
    await page.getByRole("button", { name: /^JOIN\s*→?$/ }).click();
    await page.getByRole("button", { name: "CONFIRM JOIN" }).click();
    await expect(page).toHaveURL(/\/my\?joined=.*month=2026-08/);
    await expect(page.getByRole("heading", { name: "내 참여 일정" })).toBeVisible();

    await page.evaluate(() => {
      const storageKey = Object.keys(localStorage).find((key) => key.startsWith("oa:mock-repository:"));
      const raw = storageKey ? localStorage.getItem(storageKey) : null;
      if (!storageKey || !raw) throw new Error("No persisted mock participation");
      const state = JSON.parse(raw) as { programs: Array<{ id: string; status: string }> };
      const program = state.programs.find((item) => item.id === "program-gathering-028");
      if (!program) throw new Error("Expected exhibition program");
      program.status = "COMPLETED";
      localStorage.setItem(storageKey, JSON.stringify(state));
    });

    await page.goto("/my?month=2026-08");
    await expect(page.getByRole("link", { name: /리움 전시 같이 보기/ })).toBeVisible();
    await page.getByRole("button", { name: /후기 작성/ }).click();
    await page.getByRole("textbox", { name: "내 후기" }).fill("전시에서 동선과 빛의 관계를 다시 봤다.");
    await page.getByRole("button", { name: "후기 저장" }).click();
    await expect(page.getByText("전시에서 동선과 빛의 관계를 다시 봤다.", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("전시에서 동선과 빛의 관계를 다시 봤다.", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "다음 달" }).click();
    await expect(page).toHaveURL(/month=2026-09/);
    await expect(page.getByText("이달의 참여 일정이 없습니다.", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "이전 달" }).click();
    await expect(page.getByText("전시에서 동선과 빛의 관계를 다시 봤다.", { exact: true })).toBeVisible();
  });

  test("PROPOSE → New Gathering → Preview → Submit → MY Pending", async ({
    page,
  }) => {
    await resetMock(page);

    await openProposal(page);

    await expect(page.getByRole("heading", { name: /PROPOSE A\s+GATHERING/i })).toBeVisible();
    await expectAboveDock(page, await actionNamed(page, /^NEXT$/i));

    await advanceToCost(page, {
      title: "작은 재료 오브젝트 만들기",
      categoryName: /^WORKSHOP$/i,
      categoryValue: "WORKSHOP",
    });
    await chooseControl(page, /^(?:COST|COST TYPE)/i, /^HOST[ _]COLLECT$/i, "HOST_COLLECT");
    await page.getByLabel(/^PARTICIPATION FEE/i).fill("25000");
    await page.getByLabel(/^PAYMENT INFO/i).fill("신한 000-000-000000 오민서");
    await (await actionNamed(page, /^NEXT$/i)).click();
    await page
      .getByLabel(/^DESCRIPTION/i)
      .fill("한강 주변의 공공 공간과 건축을 함께 걷습니다.");

    await (await actionNamed(page, /^PREVIEW(?:\s*→)?$/i)).click();

    await expect(page.getByText("작은 재료 오브젝트 만들기", { exact: true })).toBeVisible();
    await expect(page.getByText(/GATHERING\s*\/\s*WORKSHOP/i)).toBeVisible();
    await expect(page.getByText(/29\s+AUG\s+2026/)).toBeVisible();
    await expect(page.getByText(/25,000 KRW\s*·\s*HOST COLLECT/i)).toBeVisible();

    const submit = await actionNamed(page, /^SUBMIT FOR APPROVAL(?:\s*→)?$/i);
    await expect(submit).toBeEnabled();
    await submit.click();

    await expect(page).toHaveURL(/\/my\?proposal=.*&status=pending$/);
    await expect(page.getByRole("heading", { name: /^MY$/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: "작은 재료 오브젝트 만들기" })).toBeVisible();
    await expect(page.getByText(/^PENDING$/i).first()).toBeVisible();
    await expect(page.getByText(/승인 전까지 공개 Program에는 표시되지 않습니다/)).toBeVisible();
  });

  test("Gathering cost fields follow the selected cost policy", async ({ page }) => {
    await resetMock(page);

    await openProposal(page);

    await advanceToCost(page);
    await chooseControl(page, /^(?:COST|COST TYPE)/i, /^FREE$/i, "FREE");
    await expect(page.getByLabel(/^ESTIMATED PRICE/i)).toHaveCount(0);
    await expect(page.getByLabel(/^PARTICIPATION FEE/i)).toHaveCount(0);
    await expect(page.getByLabel(/^PAYMENT INFO/i)).toHaveCount(0);

    await chooseControl(
      page,
      /^(?:COST|COST TYPE)/i,
      /^INDIVIDUAL[ _]PURCHASE$/i,
      "INDIVIDUAL_PURCHASE",
    );
    await expect(page.getByLabel(/^ESTIMATED PRICE/i)).toBeVisible();
    await expect(page.getByLabel(/^PURCHASE URL/i)).toBeVisible();
    await expect(page.getByLabel(/^PURCHASE NOTE/i)).toBeVisible();
    await expect(page.getByLabel(/^PAYMENT INFO/i)).toHaveCount(0);

    await chooseControl(
      page,
      /^(?:COST|COST TYPE)/i,
      /^HOST[ _]COLLECT$/i,
      "HOST_COLLECT",
    );
    await expect(page.getByLabel(/^PARTICIPATION FEE/i)).toBeVisible();
    await expect(page.getByLabel(/^FEE INCLUDES/i)).toBeVisible();
    await expect(page.getByLabel(/^PAYMENT INFO/i)).toBeVisible();
    await expect(page.getByLabel(/^PAYMENT DEADLINE/i)).toBeVisible();
    await expect(page.getByLabel(/^CANCELLATION POLICY/i)).toBeVisible();
    await expect(page.getByLabel(/^PURCHASE URL/i)).toHaveCount(0);
  });

  test("Gathering schedule keeps time fields aligned during validation", async ({ page }) => {
    await page.goto("/gatherings/propose");
    await page.getByLabel(/^TITLE$/i).fill("시간 정렬 확인");
    await chooseControl(page, /^CATEGORY$/i, /^CASUAL$/i, "CASUAL");
    const next = page.getByRole("button", { name: "NEXT", exact: true });
    await next.click();

    const start = page.getByLabel("START TIME", { exact: true });
    const end = page.getByLabel(/^END TIME\b/i);
    async function expectAligned() {
      await expect(start).toBeVisible();
      await expect(end).toBeVisible();
      const bounds = await page.locator(".oa-proposal-schedule .oa-field-grid").evaluate((grid) =>
        Array.from(grid.querySelectorAll("label, input"), (element) => {
          const { left, top, width, height } = element.getBoundingClientRect();
          return { left, top, width, height };
        }),
      );
      const [firstLabel, firstInput, secondLabel, secondInput] = bounds;
      expect(firstLabel.top).toBeCloseTo(secondLabel.top, 0);
      expect(firstInput.top).toBeCloseTo(secondInput.top, 0);
      expect(firstInput.height).toBeCloseTo(secondInput.height, 0);
      expect(firstInput.height).toBeGreaterThanOrEqual(44);
      expect(secondInput.left).toBeGreaterThan(firstInput.left + firstInput.width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()?.width);
    }

    await expectAligned();
    await page.getByLabel("DATE", { exact: true }).fill("2026-08-29");
    await start.fill("14:00");
    await end.fill("13:00");
    await page.getByLabel("PLACE", { exact: true }).fill("뚝섬한강공원");
    await next.click();
    await expect(end).toBeFocused();
    await expect(page.getByText("종료 시간은 시작 시간 이후여야 합니다.", { exact: true })).toBeVisible();
    await expectAligned();

    await end.fill("15:00");
    await next.click();
    await expect(page.getByRole("heading", { name: "참가 인원", exact: true })).toBeVisible();
    const waitlist = page.getByRole("checkbox", { name: /^WAITLIST/ });
    await expect(waitlist).toBeChecked();
    await waitlist.uncheck();
    await expect(waitlist).not.toBeChecked();
  });

  test("Create moves focus to the first invalid field", async ({ page }) => {
    await resetMock(page);

    await openProposal(page);

    await (await actionNamed(page, /^NEXT$/i)).click();
    await expect(page.getByLabel(/^TITLE/i)).toBeFocused();
    await expect(page.getByText("제목을 입력해 주세요.", { exact: true })).toBeVisible();
  });
});
