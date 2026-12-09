import {
  EMAIL_TEMPLATE_DEFINITIONS,
  defaultEmailContent,
  emailSampleVariables,
  validateEmailTemplate,
  type EmailTemplateContent,
  type EmailTemplateKey,
} from "@vh/shared";
import { describe, expect, it } from "vitest";
import { renderEmail, type ResolvedEmailLayout } from "./email-renderer";
import { emailMediaUrl } from "./email-urls";

const ENV = { NODE_ENV: "production", S3_PUBLIC_URL: "https://media.vhteamfighters.pt", NEXT_PUBLIC_APP_URL: "https://vhteamfighters.pt" };

const LAYOUT: ResolvedEmailLayout = {
  clubName: "VH Team Fighters",
  logoUrl: emailMediaUrl("branding/logo.png", ENV),
  headerImageUrl: null,
  primaryColor: "#b01020",
  footerText: "Rua do Clube, 1\n4000-000 Porto",
  social: [
    { label: "Instagram", url: "https://instagram.com/vhteamfighters" },
    { label: "WhatsApp", url: "https://wa.me/351912345678" },
  ],
  legalNote: "Recebeu este email por ser atleta do clube.",
  theme: "light",
  logoPosition: "center",
  logoSize: "medium",
  footerImageUrl: null,
  footerImagePosition: "center",
  footerImageLinkUrl: null,
  textAlign: "left",
  signature: "Cumprimentos,\nVH Team Fighters",
};

function linkVars(key: EmailTemplateKey) {
  return EMAIL_TEMPLATE_DEFINITIONS.find((d) => d.key === key)!.variables.filter((v) => v.link).map((v) => v.key);
}

function render(
  key: EmailTemplateKey,
  content: EmailTemplateContent = defaultEmailContent(key),
  vars = emailSampleVariables(key),
  layout: ResolvedEmailLayout = LAYOUT,
) {
  return renderEmail({
    content,
    layout,
    vars,
    linkVariables: linkVars(key),
    imageUrl: (k) => emailMediaUrl(k, ENV),
  });
}

describe("default templates", () => {
  for (const def of EMAIL_TEMPLATE_DEFINITIONS) {
    it(`${def.key}: defaults are valid and render (snapshot)`, () => {
      expect(validateEmailTemplate(def.key, def.defaults).errors).toEqual([]);
      const out = render(def.key);
      expect(out.html).not.toMatch(/\{[a-z_]+\}/);
      expect(out.text).not.toMatch(/\{[a-z_]+\}/);
      expect({ subject: out.subject, preheader: out.preheader, text: out.text }).toMatchSnapshot();
      expect(out.html).toMatchSnapshot();
    });
  }

  it("the reset email has a button to the link and the signature", () => {
    const out = render("password_reset");
    expect(out.html).toContain('href="https://vhteamfighters.pt/admin/reset-password?token=exemplo"');
    expect(out.html).toContain("Cumprimentos,<br>VH Team Fighters");
    expect(out.text).toContain("Repor palavra-passe: https://vhteamfighters.pt/admin/reset-password?token=exemplo");
  });
});

describe("escaping and sanitising", () => {
  const evil = '<script>alert(1)</script> & "x" <img src=x onerror=alert(1)>';

  it("escapes variable values everywhere (HTML, alt, subject in <title>)", () => {
    const out = render("payment_overdue", undefined, { ...emailSampleVariables("payment_overdue"), nome: evil, tipo: evil });
    expect(out.html).not.toContain("<script>");
    expect(out.html).not.toContain("<img src=x");
    expect(out.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;");
    expect(out.text).toContain(evil);
  });

  it("a value can never add formatting or links", () => {
    const content: EmailTemplateContent = {
      subject: "s",
      preheader: "",
      signature: "",
      blocks: [{ type: "paragraph", text: "Olá {nome}" }],
    };
    const out = render("payment_overdue", content, { nome: "**x** [y](https://evil.example)" });
    expect(out.html).not.toContain("<strong>x");
    expect(out.html).not.toContain('href="https://evil.example');
    expect(out.html).toContain("Olá **x** [y](https://evil.example)</p>");
  });

  it("escapes template text typed by the admin and renders only bold / italic / safe links", () => {
    const content: EmailTemplateContent = {
      subject: "Olá <b>",
      preheader: "",
      signature: "",
      blocks: [
        { type: "paragraph", text: "<style>body{}</style> **forte** *leve* [site](https://vhteamfighters.pt) [mau](javascript:alert(1))" },
        { type: "button", label: "Clica", href: "javascript:alert(1)" },
        { type: "button", label: "Contacto", href: "mailto:geral@vhteamfighters.pt" },
      ],
    };
    const out = render("payment_overdue", content);
    expect(out.html).toContain("&lt;style&gt;body{}&lt;/style&gt;");
    expect(out.html).toContain("<strong>forte</strong> <em>leve</em>");
    const underlineContent: EmailTemplateContent = {
      subject: "s",
      preheader: "",
      signature: "",
      blocks: [{ type: "paragraph", text: "Texto __sublinhado__ aqui" }],
    };
    expect(render("payment_overdue", underlineContent).html).toContain("<u>sublinhado</u>");
    expect(out.html).toContain('<a href="https://vhteamfighters.pt"');
    expect(out.html).not.toMatch(/javascript:/i);
    expect(out.html).not.toContain(">Clica<");
    expect(out.html).toContain('href="mailto:geral@vhteamfighters.pt"');
    expect(out.html).toContain("<title>Olá &lt;b&gt;</title>");
  });

  it("drops a button whose link variable has no usable value", () => {
    const out = render("password_reset", undefined, { ...emailSampleVariables("password_reset"), link: "javascript:alert(1)" });
    expect(out.html).not.toContain("Repor palavra-passe</a>");
    expect(out.html).not.toMatch(/javascript:/i);
  });
});

describe("plain text version", () => {
  it("is generated from the blocks, with links spelled out and the footer", () => {
    const content: EmailTemplateContent = {
      subject: "s",
      preheader: "",
      signature: "",
      blocks: [
        { type: "heading", text: "Novidades" },
        { type: "paragraph", text: "Vê o [site]({link_site}) e **confirma**." },
        { type: "divider" },
        { type: "button", label: "Abrir", href: "{link_site}" },
      ],
    };
    const out = render("payment_overdue", content, emailSampleVariables("payment_overdue"), {
      ...LAYOUT,
      signature: "Até breve,\n{clube}",
    });
    expect(out.text).toBe(
      [
        "Novidades",
        "",
        "Vê o site (https://vhteamfighters.pt) e confirma.",
        "",
        "----------",
        "",
        "Abrir: https://vhteamfighters.pt",
        "",
        "Até breve,",
        "VH Team Fighters",
        "",
        "--",
        "VH Team Fighters",
        "Rua do Clube, 1\n4000-000 Porto",
        "Instagram: https://instagram.com/vhteamfighters",
        "WhatsApp: https://wa.me/351912345678",
        "Recebeu este email por ser atleta do clube.",
        "",
      ].join("\n"),
    );
  });
});

describe("images", () => {
  it("only absolute https URLs, never relative or localhost", () => {
    const content: EmailTemplateContent = {
      subject: "s",
      preheader: "",
      signature: "",
      blocks: [
        { type: "image", key: "uploads/cartaz.png", alt: "Cartaz do torneio", maxWidth: 900 },
        { type: "image", key: "../etc/passwd", alt: "x", maxWidth: 300 },
      ],
    };
    const out = render("payment_overdue", content);
    const srcs = [...out.html.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
    expect(srcs).toEqual(["https://media.vhteamfighters.pt/branding/logo.png", "https://media.vhteamfighters.pt/uploads/cartaz.png"]);
    expect(out.html).toContain('alt="Cartaz do torneio" width="536"');
    expect(out.html).not.toMatch(/localhost|src="\//);
  });

  it("without a logo shows the club name", () => {
    const out = renderEmail({
      content: defaultEmailContent("payment_overdue"),
      layout: { ...LAYOUT, logoUrl: null },
      vars: emailSampleVariables("payment_overdue"),
      linkVariables: [],
      imageUrl: () => null,
    });
    expect(out.html).not.toContain("<img");
    expect(out.html).toContain('font-size:20px;font-weight:700;color:#1a1a1a">VH Team Fighters</span>');
  });
});

describe("layout appearance", () => {
  const minimal = defaultEmailContent("payment_overdue");

  it("dark theme uses fixed dark backgrounds", () => {
    const out = render("payment_overdue", minimal, undefined, { ...LAYOUT, theme: "dark" });
    expect(out.html).toContain('bgcolor="#18181b"');
    expect(out.html).toContain("background:#0b0b0c");
    expect(out.html).not.toContain("@media (prefers-color-scheme:dark)");
  });

  it("light theme keeps professional #1a1a1a text", () => {
    const out = render("payment_overdue", minimal, undefined, LAYOUT);
    expect(out.html).toContain("color:#1a1a1a");
    expect(out.html).toContain('bgcolor="#ffffff"');
  });

  it("aligns the logo and sizes it", () => {
    const out = render("payment_overdue", minimal, undefined, {
      ...LAYOUT,
      logoPosition: "right",
      logoSize: "large",
    });
    expect(out.html).toContain('align="right"');
    expect(out.html).toContain('height="80"');
    expect(out.html).toContain("max-height:80px");
  });

  it("bounds the header logo (medium) and keeps the footer logo smaller", () => {
    const footerUrl = emailMediaUrl("branding/selo.png", ENV)!;
    const out = render("payment_overdue", minimal, undefined, {
      ...LAYOUT,
      logoSize: "medium",
      footerImageUrl: footerUrl,
    });
    expect(out.html).toContain('height="68"');
    expect(out.html).toContain("max-height:68px");
    expect(out.html).toContain('height="40"');
    expect(out.html).toContain("max-height:40px");
    const headerIdx = out.html.indexOf('height="68"');
    const footerIdx = out.html.indexOf('height="40"');
    expect(headerIdx).toBeGreaterThan(-1);
    expect(footerIdx).toBeGreaterThan(headerIdx);
  });

  it("renders the CTA button in its own full-width centered row", () => {
    const out = render("enrollment_received");
    expect(out.html).toMatch(
      /<table role="presentation" width="100%" cellspacing="0" cellpadding="0"[^>]*>[\s\S]*?<td align="center" style="padding:20px 0">[\s\S]*?Ver inscrições<\/a>/,
    );
    const buttonBlockEnd = out.html.indexOf("Ver inscrições</a>");
    const signatureStart = out.html.indexOf("Cumprimentos,<br>VH Team Fighters");
    expect(buttonBlockEnd).toBeGreaterThan(-1);
    expect(signatureStart).toBeGreaterThan(buttonBlockEnd);
    // Closing the full-width CTA row before the signature paragraph.
    expect(out.html.slice(buttonBlockEnd, signatureStart)).toContain("</table></td></tr></table>");
  });

  it("renders enrollment details as a two-column table with mailto/tel and Sim", () => {
    const out = render("enrollment_received");
    expect(out.html).toContain(">Nome</td>");
    expect(out.html).toContain(">Email</td>");
    expect(out.html).toContain(">Telefone</td>");
    expect(out.html).toContain(">Mensagem</td>");
    expect(out.html).toContain(">Consentimento de privacidade</td>");
    expect(out.html).toContain('href="mailto:rui@exemplo.pt"');
    expect(out.html).toContain('href="tel:912345678"');
    expect(out.html).toContain(">Sim</td>");
    expect(out.html).not.toContain(">sim</td>");
    expect(out.text).toContain("Consentimento de privacidade: Sim");
  });

  it("payment reminder copy does not repeat the charge type inside parentheses", () => {
    const before = render("payment_before_due");
    expect(before.text).toContain(
      "Lembramos que a sua mensalidade referente a dezembro de 2026 no valor de 35,00 € vence a 08/12/2026.",
    );
    expect(before.text).not.toMatch(/mensalidade \(Mensalidade/);
    const overdue = render("payment_overdue");
    expect(overdue.text).toContain(
      "A sua mensalidade referente a dezembro de 2026 no valor de 35,00 € está em atraso desde 08/12/2026.",
    );
    expect(overdue.text).not.toMatch(/mensalidade \(Mensalidade/);
  });

  it("renders a linked footer image", () => {
    const footerUrl = emailMediaUrl("branding/selo.png", ENV)!;
    const out = render("payment_overdue", minimal, undefined, {
      ...LAYOUT,
      footerImageUrl: footerUrl,
      footerImagePosition: "left",
      footerImageLinkUrl: "https://vhteamfighters.pt/patrocinadores",
    });
    expect(out.html).toContain(footerUrl);
    expect(out.html).toContain('href="https://vhteamfighters.pt/patrocinadores"');
    expect(out.html).toContain('align="left"');
    expect(out.html).toContain("max-height:40px");
  });
});

describe("validation (shared, enforced by the API on save)", () => {
  it("rejects unknown variables with the list of valid ones", () => {
    const content = { ...defaultEmailContent("payment_overdue"), subject: "Atraso de {nme}" };
    expect(validateEmailTemplate("payment_overdue", content).errors).toEqual([
      "Variável desconhecida neste email: {nme}. Podes usar: {nome}, {tipo}, {plano}, {periodo}, {referencia}, {valor}, {vencimento}, {clube}, {link_site}.",
    ]);
  });

  it("requires the variables the email cannot work without", () => {
    const content = defaultEmailContent("password_reset");
    content.blocks = content.blocks.filter((b) => b.type !== "button");
    expect(validateEmailTemplate("password_reset", content).errors).toEqual(["Este email precisa da variável {link}."]);
    const notif = { ...defaultEmailContent("notification"), blocks: [{ type: "paragraph" as const, text: "Olá" }] };
    expect(validateEmailTemplate("notification", notif).errors).toEqual(["Este email precisa da variável {mensagem}."]);
  });

  it("rejects unsafe links, buttons to non-link variables, images without alt and unknown blocks", () => {
    const content: EmailTemplateContent = {
      subject: "s",
      preheader: "",
      signature: "",
      blocks: [
        { type: "paragraph", text: "[x](http://inseguro.pt) [y](javascript:alert(1)) [z]({nome})" },
        { type: "button", label: "Ir", href: "{nome}" },
        { type: "image", key: "uploads/a.png", alt: "", maxWidth: 40 },
        { type: "html", text: "<b>" } as never,
      ],
    };
    expect(validateEmailTemplate("payment_overdue", content).errors).toEqual([
      "A ligação «x» no bloco 1 tem de começar por https://, mailto: ou tel:.",
      "A ligação «y» no bloco 1 tem de começar por https://, mailto: ou tel:.",
      "A ligação «z» no bloco 1 usa {nome}, que não é um endereço neste email.",
      "O botão do bloco 2 só pode abrir {link_site} ou um endereço https://.",
      "Escreve o texto alternativo da imagem no bloco 3.",
      "A largura da imagem no bloco 3 tem de estar entre 80 e 600 píxeis.",
      "O bloco 4 não é de um tipo suportado.",
    ]);
  });

  it("strips unknown fields and control characters", () => {
    const { content } = validateEmailTemplate("payment_overdue", {
      subject: " Olá\u0000 ",
      preheader: "",
      signature: "",
      blocks: [{ type: "paragraph", text: "a\r\nb", style: "color:red", onclick: "x" }],
    });
    expect(content.subject).toBe("Olá");
    expect(content.blocks).toEqual([{ type: "paragraph", text: "a\nb" }]);
  });
});
