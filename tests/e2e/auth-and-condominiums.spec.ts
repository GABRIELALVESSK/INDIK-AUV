import { expect, test } from "@playwright/test";

test.describe("Autenticação e Condomínios (Fase 1)", () => {
  test("redireciona usuário não autenticado para /login", async ({ page }) => {
    await page.goto("/condominios");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  });

  test("exibe erro em português ao tentar login inválido", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-mail").fill("invalido@empresa.com.br");
    await page.getByLabel("Senha").fill("senhaerrada");
    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(page.getByRole("alert")).toContainText(
      "E-mail ou senha inválidos",
    );
  });
});
