import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdminListBody } from "./admin-list-body";

describe("AdminListBody", () => {
  it("shows a loading skeleton", () => {
    const html = renderToStaticMarkup(
      <AdminListBody loading empty={false} emptyTitle="Vazio">
        <p>lista</p>
      </AdminListBody>,
    );
    expect(html).toContain("A carregar");
    expect(html).not.toContain("lista");
  });

  it("shows empty state with next action", () => {
    const html = renderToStaticMarkup(
      <AdminListBody
        loading={false}
        empty
        emptyTitle="Ainda sem itens"
        emptyDescription="Cria o primeiro."
        actionLabel="Novo"
        onAction={() => undefined}
      >
        <p>lista</p>
      </AdminListBody>,
    );
    expect(html).toContain("Ainda sem itens");
    expect(html).toContain("Novo");
    expect(html).not.toContain("lista");
  });

  it("renders children when loaded and non-empty", () => {
    const html = renderToStaticMarkup(
      <AdminListBody loading={false} empty={false} emptyTitle="Vazio">
        <p>conteudo</p>
      </AdminListBody>,
    );
    expect(html).toContain("conteudo");
  });
});
