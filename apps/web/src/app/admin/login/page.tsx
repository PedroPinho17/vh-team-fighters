import { LoginForm } from "@/components/login-form";
import { AdminDocumentTitle } from "@/components/admin/admin-document-title";

export default function AdminLoginPage() {
  return (
    <main id="conteudo" className="flex min-h-dvh items-center justify-center bg-ink px-4 py-8">
      <AdminDocumentTitle />
      <LoginForm />
    </main>
  );
}
