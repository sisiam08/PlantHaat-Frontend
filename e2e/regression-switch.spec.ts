import { expect, test } from "@playwright/test";

import { ADMIN, BASE, SELLER, loginBrowser, requireStack } from "./part4-helpers";

test.setTimeout(120_000);
requireStack();

type StateStyle = {
  state: string | null;
  background: string;
  border: string;
  thumbOffset: string | null;
  indicatorPresent: boolean;
};

async function readTokens(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const probe = document.createElement("span");
    document.body.appendChild(probe);
    const read = (name: string) => {
      probe.style.color = `var(${name})`;
      return window.getComputedStyle(probe).color;
    };
    const tokens = {
      primary: read("--primary"),
      input: read("--input"),
      card: read("--card"),
    };
    probe.remove();
    return tokens;
  });
}

function readState(locator: import("@playwright/test").Locator) {
  return locator.evaluate((element): StateStyle => {
    const style = window.getComputedStyle(element);
    const thumb = element.querySelector<HTMLElement>('[data-slot="switch-thumb"]');
    const thumbStyle = thumb ? window.getComputedStyle(thumb) : null;
    return {
      state: element.getAttribute("data-state"),
      background: style.backgroundColor,
      border: style.borderColor,
      thumbOffset: thumbStyle ? `${thumbStyle.translate} ${thumbStyle.transform}` : null,
      indicatorPresent: Boolean(element.querySelector('[data-slot="checkbox-indicator"] svg')),
    };
  });
}

async function assertCheckboxStates(
  checkbox: import("@playwright/test").Locator,
  tokens: { primary: string; input: string; card: string },
) {
  await expect(checkbox).toBeVisible();
  if ((await readState(checkbox)).state === "checked") {
    await checkbox.click();
    await expect(checkbox).toHaveAttribute("data-state", "unchecked");
  }
  await checkbox.page().waitForTimeout(250);
  const unchecked = await readState(checkbox);
  expect(unchecked.indicatorPresent).toBe(false);
  expect(unchecked.background).toBe(tokens.card);
  expect(unchecked.border).toBe(tokens.input);

  await checkbox.click();
  await expect(checkbox).toHaveAttribute("data-state", "checked");
  await checkbox.page().waitForTimeout(250);
  const checked = await readState(checkbox);
  expect(checked.indicatorPresent).toBe(true);
  expect(checked.background).toBe(tokens.primary);
  expect(checked.border).toBe(tokens.primary);
}

test("switch keeps the swapped ON/OFF colours while checkbox is light unchecked and primary when checked", async ({
  page,
}) => {
  await loginBrowser(page.context(), SELLER);
  await page.goto(`${BASE}/seller/shop`, { waitUntil: "domcontentloaded" });

  const tokens = await readTokens(page);

  const toggle = page.locator("#freeDeliveryEnabled");
  await expect(toggle).toBeVisible();
  if ((await readState(toggle)).state === "checked") {
    await toggle.click();
    await expect(toggle).toHaveAttribute("data-state", "unchecked");
  }
  await page.waitForTimeout(250);
  const switchOff = await readState(toggle);
  await toggle.click();
  await expect(toggle).toHaveAttribute("data-state", "checked");
  await page.waitForTimeout(250);
  const switchOn = await readState(toggle);

  // NEW ON = old OFF (input); NEW OFF = old ON (primary).
  expect(switchOn.background).toBe(tokens.input);
  expect(switchOff.background).toBe(tokens.primary);
  expect(switchOn.thumbOffset).not.toBe(switchOff.thumbOffset);

  const checkbox = page.locator('[data-slot="checkbox"]').first();
  await expect(checkbox).toBeVisible();
  const state = await readState(checkbox);
  if (state.state === "checked") {
    expect(state.background).toBe(tokens.primary);
    expect(state.border).toBe(tokens.primary);
    expect(state.indicatorPresent).toBe(true);
  } else {
    expect(state.background).toBe(tokens.card);
    expect(state.border).toBe(tokens.input);
    expect(state.indicatorPresent).toBe(false);
  }
  if (await checkbox.isEnabled()) {
    await assertCheckboxStates(checkbox, tokens);
  }
});

test("admin checkboxes render the shared light unchecked surface, visible border and checked indicator", async ({
  page,
}) => {
  await loginBrowser(page.context(), ADMIN);
  await page.goto(`${BASE}/admin/delivery-rates`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Stale only", { exact: true })).toBeVisible({
    timeout: 30_000,
  });
  const tokens = await readTokens(page);

  const staleOnly = page.getByRole("checkbox", { name: "Stale only" });
  await assertCheckboxStates(staleOnly, tokens);

  const available = page.getByRole("checkbox", { name: "Available" });
  await expect(available).toHaveAttribute("data-state", "checked");
  const availableStyle = await readState(available);
  expect(availableStyle.background).toBe(tokens.primary);
  expect(availableStyle.border).toBe(tokens.primary);
  expect(availableStyle.indicatorPresent).toBe(true);

  const selectable = page.getByRole("checkbox", { name: /^Selectable: / }).first();
  if (await selectable.count()) {
    await expect(selectable).toBeVisible();
    await expect(selectable).toHaveAttribute("data-slot", "checkbox");
  }
});
