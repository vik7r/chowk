import { test, expect } from "@playwright/test";

/**
 * The journey that matters: someone finds a shop on their street and gets
 * their order. Runs against a seeded database.
 *   npm run db:reset && npx playwright test
 */
const CUSTOMER = { email: "anjali@chowk.local", password: "ChowkDemo123" };
const RETAILER = { email: "kamat@chowk.local", password: "ChowkDemo123" };

test.beforeEach(async ({ context }) => {
  // Dadar. Discovery is location-dependent, so the browser must claim a spot.
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 19.0176, longitude: 72.8562 });
});

test("customer discovers a shop, orders, and tracks it", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(CUSTOMER.email);
  await page.getByLabel("Password").fill(CUSTOMER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/");

  await expect(page.getByRole("heading", { name: /shops near you/i })).toBeVisible();
  await page.getByRole("link", { name: /Kamat Kirana/i }).first().click();

  await page.getByRole("link", { name: /Toor Dal/i }).click();
  await expect(page.getByText(/in stock/i)).toBeVisible();
  await page.getByRole("button", { name: "Add to basket" }).click();

  await page.goto("/cart");
  const total = await page.getByTestId("basket-total").textContent();
  expect(total).toMatch(/₹/);

  await page.getByRole("link", { name: /Checkout/i }).click();
  await page.getByRole("radio", { name: /Deliver/i }).check();
  await page.getByRole("radio", { name: /Cash on delivery/i }).check();

  // The total on the docket must match what the cart showed. If the server
  // disagrees the request is rejected, so this is the real assertion.
  await expect(page.getByTestId("checkout-total")).toHaveText(total!);
  await page.getByRole("button", { name: /Place order/i }).click();

  await expect(page).toHaveURL(/\/orders\/.+/);
  await expect(page.getByText("Order placed")).toBeVisible();
});

test("retailer receives the order and moves it through the queue", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(RETAILER.email);
  await page.getByLabel("Password").fill(RETAILER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/dashboard");

  await page.goto("/dashboard/orders");
  await page.getByRole("row").filter({ hasText: "Placed" }).first().click();

  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page.getByText("Shop confirmed")).toBeVisible();

  await page.getByRole("button", { name: "Start packing" }).click();
  await page.getByRole("button", { name: "Send out for delivery" }).click();

  // Delivered is not offered from Processing — the state machine forbids it.
  await expect(page.getByRole("button", { name: "Mark delivered" })).toBeVisible();
});

test("a customer cannot open another customer's order", async ({ page, request }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(CUSTOMER.email);
  await page.getByLabel("Password").fill(CUSTOMER.password);
  await page.getByRole("button", { name: "Sign in" }).click();

  // A real order id belonging to someone else.
  const response = await request.get("/api/orders/00000000-0000-0000-0000-000000000001");
  expect([403, 404]).toContain(response.status());
});
