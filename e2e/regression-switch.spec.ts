import { expect, test } from "@playwright/test";

import { BASE, SELLER, loginBrowser, requireStack } from "./part4-helpers";

test.setTimeout(120_000);
requireStack();

type StateStyle = {
  state: string | null;
  background: string;
  border: string;
  thumbOffset: string | null;
};

test("switch and checkbox render the exact swapped ON/OFF colours", async ({ page }) => {
  await loginBrowser(page.context(), SELLER);
  await page.goto(`${BASE}/seller/shop`, { waitUntil: "domcontentloaded" });

  const tokens = await page.evaluate(() => {
    const probe = document.createElement("span");
    document.body.appendChild(probe);
    const read = (name: string) => {
      probe.style.color = `var(${name})`;
      return window.getComputedStyle(probe).color;
    };
    const primary = read("--primary");
    const input = read("--input");
    probe.remove();
    return { primary, input };
  });

  const read = (locator: ReturnType<typeof page.locator>) =>
    locator.evaluate((element): StateStyle => {
      const style = window.getComputedStyle(element);
      const thumb = element.querySelector<HTMLElement>('[data-slot="switch-thumb"]');
      const thumbStyle = thumb ? window.getComputedStyle(thumb) : null;
      return {
        state: element.getAttribute("data-state"),
        background: style.backgroundColor,
        border: style.borderColor,
        thumbOffset: thumbStyle ? `${thumbStyle.translate} ${thumbStyle.transform}` : null,
      };
    });

  const toggle = page.locator("#freeDeliveryEnabled");
  await expect(toggle).toBeVisible();
  if ((await read(toggle)).state === "checked") {
    await toggle.click();
    await expect(toggle).toHaveAttribute("data-state", "unchecked");
  }
  await page.waitForTimeout(250);
  const switchOff = await read(toggle);
  await toggle.click();
  await expect(toggle).toHaveAttribute("data-state", "checked");
  await page.waitForTimeout(250);
  const switchOn = await read(toggle);

  // NEW ON = old OFF (input); NEW OFF = old ON (primary).
  expect(switchOn.background).toBe(tokens.input);
  expect(switchOff.background).toBe(tokens.primary);
  expect(switchOn.thumbOffset).not.toBe(switchOff.thumbOffset);

  const checkbox = page.locator('[data-slot="checkbox"]').first();
  await expect(checkbox).toBeVisible();
  if ((await read(checkbox)).state === "checked") {
    await checkbox.click();
    await expect(checkbox).toHaveAttribute("data-state", "unchecked");
  }
  await page.waitForTimeout(250);
  const checkboxOff = await read(checkbox);
  await checkbox.click();
  await expect(checkbox).toHaveAttribute("data-state", "checked");
  await page.waitForTimeout(250);
  const checkboxOn = await read(checkbox);

  expect(checkboxOn.background).toBe(tokens.input);
  expect(checkboxOff.background).toBe(tokens.primary);
  expect(checkboxOn.border).toBe(tokens.input);
  expect(checkboxOff.border).toBe(tokens.primary);
});
