import { expect, test } from "@playwright/test";

test.describe("auth & health smoke checks", () => {
  test("health endpoint responds ok", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { status?: string };
    expect(body.status).toBe("ok");
  });

  test("protected APIs reject unauthenticated requests", async ({ request }) => {
    const jobsRes = await request.get("/api/jobs");
    expect(jobsRes.status()).toBe(401);

    const exportRes = await request.get("/api/export/csv?dataset=jobs");
    expect(exportRes.status()).toBe(401);
  });

  test("root redirects unauthenticated visitors to /login", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByLabel("Password")).toBeVisible();
  });

  test("authenticated navigation across primary routes", async ({ page }) => {
    const password = process.env.TEST_APP_PASSWORD;
    test.skip(!password, "Set TEST_APP_PASSWORD to run authenticated smoke test");

    await page.goto("/login");
    await page.getByLabel("Password").fill(password ?? "");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/$/);

    for (const route of ["/unpaid", "/jobs", "/clients", "/import", "/settings"]) {
      await page.goto(route);
      await expect(page).toHaveURL(new RegExp(`${route}$`));
    }

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});
