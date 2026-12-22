/**
 * Privacy policy (pt-PT). Single source for the seed (PageContent "privacidade")
 * and the public /privacidade fallback when the CMS page is empty — so production
 * always shows the full policy that the enrollment form asks people to accept.
 */
import { getBrandConfig } from "./brand";

const BRAND = getBrandConfig();

export const PRIVACY_POLICY_TITLE = "Política de privacidade";
export const PRIVACY_POLICY_INTRO = "Última atualização: outubro de 2026";
export const PRIVACY_POLICY_SEO_TITLE = `Política de privacidade — ${BRAND.clubName}`;
export const PRIVACY_POLICY_SEO_DESCRIPTION =
  `Informação sobre o tratamento de dados pessoais no site ${BRAND.clubName}.`;

export const PRIVACY_POLICY_MARKDOWN = [
  "## 1. Responsável pelo tratamento",
  "",
  `${BRAND.clubName} (${BRAND.location}) é responsável pelo tratamento dos dados pessoais recolhidos através deste site, em especial pelo formulário de inscrição / contacto.`,
  "",
  "## 2. Dados tratados",
  "",
  "Nome, email, telefone (opcional) e mensagem (opcional), bem como metadados técnicos necessários à segurança (ex.: endereço IP para limitação de pedidos abusivos).",
  "",
  "## 3. Finalidade e base legal",
  "",
  "Os dados são tratados para responder ao pedido de inscrição ou contacto, com base no consentimento prestado no formulário (RGPD art. 6.º, n.º 1, alínea a)).",
  "",
  "## 4. Conservação",
  "",
  "As inscrições são conservadas enquanto forem necessárias para o contacto e gestão interna, tipicamente até 24 meses após o último tratamento, ou até pedido de apagamento. O administrador pode anonimizar / apagar um registo no backoffice (RGPD).",
  "",
  "## 5. Direitos",
  "",
  "Pode solicitar acesso, retificação, apagamento ou limitação do tratamento contactando o email indicado na página de contactos, ou através do responsável do ginásio.",
  "",
  "## 6. Destinatários",
  "",
  "Os dados não são vendidos. Podem ser processados por prestadores técnicos (alojamento, email transacional, armazenamento de ficheiros) sob contrato e apenas para operar o site.",
  "",
  "## 7. Contacto",
  "",
  "Questões sobre privacidade: use os contactos em [/contactos](/contactos).",
].join("\n");
