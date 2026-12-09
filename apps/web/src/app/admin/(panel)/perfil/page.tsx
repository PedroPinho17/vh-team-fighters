"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { adminFetch, ApiError, uploadImage } from "@/lib/admin-api";
import { confirmDanger } from "@/lib/admin-dialog";
import { useAdminToast } from "@/components/admin/admin-toast";
import { DeviceNotifications } from "@/components/admin/device-notifications";
import {
  canRemovePasskey,
  formatPasskeyDate,
  LAST_PASSKEY_BLOCK_MESSAGE,
  refreshAdminSession,
  validateProfilePasswordChange,
} from "@/lib/admin-profile";
import { roleLabel } from "@/lib/roles";
import { mediaUrl } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { focusFirstInvalidField } from "@/lib/form-ux";
import {
  PASSWORD_MIN_LENGTH,
  passwordStrength,
  passwordStrengthLabel,
  passwordsMatch,
  validatePasswordChange,
} from "@/lib/password-ux";

type Profile = {
  id: string;
  name: string;
  email: string;
  role: string;
  image: string | null;
  updatedAt?: string | null;
};

type AuthMethods = { hasPassword: boolean; passkeyCount: number };

type PasskeyItem = {
  id: string;
  name?: string | null;
  createdAt?: string | Date | null;
  deviceType?: string | null;
};

const SECTION = "space-y-4 rounded-md border border-line bg-panel p-5 text-cream";

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

async function refreshSession() {
  try {
    await refreshAdminSession(authClient);
  } catch {
    // The profile is already saved; a stale header is not worth an error.
  }
}

export default function AdminProfilePage() {
  const { showSuccess, showError } = useAdminToast();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [methods, setMethods] = useState<AuthMethods | null>(null);
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState("");

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
  }>({});
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordHideSignal, setPasswordHideSignal] = useState(0);
  const pwdStrength = passwordStrength(next);
  const pwdMatch = passwordsMatch(next, confirmPwd);

  const [passkeyName, setPasskeyName] = useState("");
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyError, setPasskeyError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const loadPasskeys = useCallback(async () => {
    const { data, error } = await authClient.passkey.listUserPasskeys();
    if (error) throw new Error(error.message ?? "Não foi possível carregar as chaves de acesso.");
    setPasskeys((data as unknown as PasskeyItem[]) ?? []);
  }, []);

  const loadMethods = useCallback(async () => {
    setMethods(await adminFetch<AuthMethods>("/api/admin/me/auth-methods"));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [me] = await Promise.all([
          adminFetch<Profile>("/api/admin/me"),
          loadMethods(),
          loadPasskeys(),
        ]);
        if (cancelled) return;
        setProfile(me);
        setName(me.name);
      } catch (err) {
        if (!cancelled) setLoadError(errorText(err, "Não foi possível carregar o perfil."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadMethods, loadPasskeys]);

  useEffect(() => {
    if (loading || typeof window === "undefined") return;
    if (window.location.hash !== "#passkeys") return;
    document.getElementById("passkeys")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [loading]);

  async function patchProfile(body: { name?: string; image?: string | null }) {
    const updated = await adminFetch<Profile>("/api/admin/me", {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    setProfile(updated);
    setName(updated.name);
    await refreshSession();
    return updated;
  }

  async function onSaveName(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("Indica o teu nome.");
      return;
    }
    if (trimmed.length > 120) {
      setNameError("O nome pode ter no máximo 120 caracteres.");
      return;
    }
    setSavingName(true);
    setNameError("");
    try {
      await patchProfile({ name: trimmed });
      showSuccess("Nome atualizado.", { link: false });
    } catch (err) {
      setNameError(errorText(err, "Não foi possível guardar o nome."));
    } finally {
      setSavingName(false);
    }
  }

  async function onAvatarFile(file: File | undefined) {
    if (!file) return;
    setAvatarBusy(true);
    setAvatarError("");
    try {
      const { key } = await uploadImage(file, "avatars");
      await patchProfile({ image: key });
      showSuccess("Foto de perfil atualizada.", { link: false });
    } catch (err) {
      setAvatarError(errorText(err, "Não foi possível atualizar a foto."));
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onRemoveAvatar() {
    const ok = await confirmDanger({
      title: "Remover foto de perfil",
      text: "Queres remover a tua foto de perfil?",
      confirmText: "Remover",
    });
    if (!ok) return;
    setAvatarBusy(true);
    setAvatarError("");
    try {
      await patchProfile({ image: null });
      showSuccess("Foto de perfil removida.", { link: false });
    } catch (err) {
      setAvatarError(errorText(err, "Não foi possível remover a foto."));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function onChangePassword(e: FormEvent) {
    e.preventDefault();
    if (savingPassword) return;
    const errors = validatePasswordChange({
      current,
      next,
      confirm: confirmPwd,
      requireCurrent: true,
    });
    setPasswordFieldErrors({
      current: errors.current,
      next: errors.next,
      confirm: errors.confirm,
    });
    const invalid = validateProfilePasswordChange({ current, next, confirm: confirmPwd });
    if (invalid) {
      setPasswordError(invalid);
      requestAnimationFrame(() => focusFirstInvalidField(e.currentTarget));
      return;
    }
    setSavingPassword(true);
    setPasswordError("");
    try {
      // API always uses revokeOtherSessions: true (other devices are signed out).
      await adminFetch("/api/admin/me/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      setCurrent("");
      setNext("");
      setConfirmPwd("");
      setPasswordFieldErrors({});
      setPasswordHideSignal((n) => n + 1);
      showSuccess("Palavra-passe alterada. As sessões noutros dispositivos foram terminadas.", {
        link: false,
      });
    } catch (err) {
      setPasswordError(errorText(err, "Não foi possível alterar a palavra-passe."));
    } finally {
      setSavingPassword(false);
    }
  }

  async function onAddPasskey() {
    setPasskeyBusy(true);
    setPasskeyError("");
    const label = passkeyName.trim() || "Admin VH";
    try {
      const { data, error } = await authClient.passkey.addPasskey({ name: label });
      if (error) throw new Error(error.message ?? "Falha ao registar a chave de acesso.");
      const id = (data as { id?: string } | null | undefined)?.id;
      if (id) {
        await adminFetch("/api/admin/me/passkeys/registered", {
          method: "POST",
          body: JSON.stringify({ id, name: label }),
        });
      }
      setPasskeyName("");
      await Promise.all([loadPasskeys(), loadMethods()]);
      showSuccess("Chave de acesso registada.", { link: false });
    } catch (err) {
      setPasskeyError(errorText(err, "Falha ao registar a chave de acesso."));
    } finally {
      setPasskeyBusy(false);
    }
  }

  async function onRenamePasskey(id: string) {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setPasskeyError("Indica um nome para a chave de acesso.");
      return;
    }
    setPasskeyBusy(true);
    setPasskeyError("");
    try {
      await adminFetch(`/api/admin/me/passkeys/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ name: trimmed }),
      });
      setEditingId(null);
      await loadPasskeys();
      showSuccess("Chave de acesso renomeada.", { link: false });
    } catch (err) {
      setPasskeyError(errorText(err, "Não foi possível renomear a chave de acesso."));
    } finally {
      setPasskeyBusy(false);
    }
  }

  async function onDeletePasskey(pk: PasskeyItem) {
    if (methods && !canRemovePasskey(methods.hasPassword, passkeys.length)) {
      setPasskeyError(LAST_PASSKEY_BLOCK_MESSAGE);
      return;
    }
    const ok = await confirmDanger({
      title: "Remover chave de acesso",
      text: `Queres remover a chave de acesso "${pk.name || "Chave de acesso"}"?`,
      confirmText: "Remover",
    });
    if (!ok) return;
    setPasskeyBusy(true);
    setPasskeyError("");
    try {
      await adminFetch(`/api/admin/me/passkeys/${encodeURIComponent(pk.id)}`, {
        method: "DELETE",
      });
      await Promise.all([loadPasskeys(), loadMethods()]);
      showSuccess("Chave de acesso removida.", { link: false });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setPasskeyError(err.message || LAST_PASSKEY_BLOCK_MESSAGE);
        showError(err.message || LAST_PASSKEY_BLOCK_MESSAGE);
      } else {
        setPasskeyError(errorText(err, "Não foi possível remover a chave de acesso."));
      }
    } finally {
      setPasskeyBusy(false);
    }
  }

  if (loading) return <p className="text-muted">A carregar...</p>;
  if (loadError || !profile) {
    return (
      <p className="text-sm text-red-300" role="alert">
        {loadError || "Não foi possível carregar o perfil."}
      </p>
    );
  }

  const avatar = mediaUrl(profile.image, profile.updatedAt);
  const removable = methods ? canRemovePasskey(methods.hasPassword, passkeys.length) : false;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-4xl sm:text-5xl">Perfil</h1>
        <p className="mt-2 text-muted">Gere a tua identidade, palavra-passe e chaves de acesso.</p>
      </div>

      <section className={SECTION} aria-labelledby="perfil-identidade">
        <h2 id="perfil-identidade" className="font-display text-2xl">
          Identidade
        </h2>

        <div className="flex items-center gap-4">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatar}
              alt=""
              className="h-20 w-20 rounded-full border border-line object-cover"
            />
          ) : (
            <div
              className="flex h-20 w-20 items-center justify-center rounded-full border border-line bg-ink font-display text-3xl text-muted"
              aria-hidden
            >
              {(profile.name || profile.email).charAt(0).toUpperCase()}
            </div>
          )}
          <div className="space-y-2">
            <input
              ref={fileRef}
              id="perfil-avatar"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="sr-only"
              onChange={(e) => void onAvatarFile(e.target.files?.[0])}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={avatarBusy}
                onClick={() => fileRef.current?.click()}
              >
                {avatarBusy ? "A enviar..." : profile.image ? "Mudar foto" : "Carregar foto"}
              </Button>
              {profile.image && (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={avatarBusy}
                  onClick={() => void onRemoveAvatar()}
                >
                  Remover foto
                </Button>
              )}
            </div>
            {avatarError && (
              <p className="text-sm text-red-300" role="alert">
                {avatarError}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="perfil-email">Email</Label>
            <Input id="perfil-email" value={profile.email} readOnly disabled />
          </div>
          <div className="space-y-2">
            <Label htmlFor="perfil-role">Função</Label>
            <Input id="perfil-role" value={roleLabel(profile.role)} readOnly disabled />
          </div>
        </div>

        <form onSubmit={onSaveName} className="space-y-2">
          <Label htmlFor="perfil-name">Nome</Label>
          <Input
            id="perfil-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            autoComplete="name"
          />
          {nameError && (
            <p className="text-sm text-red-300" role="alert">
              {nameError}
            </p>
          )}
          <Button type="submit" disabled={savingName || name.trim() === profile.name}>
            {savingName ? "A guardar..." : "Guardar nome"}
          </Button>
        </form>
      </section>

      <section className={SECTION} aria-labelledby="perfil-password">
        <h2 id="perfil-password" className="font-display text-2xl">
          Palavra-passe
        </h2>
        <p className="text-sm text-muted">
          {methods?.hasPassword === false
            ? "Esta conta ainda não tem palavra-passe. Entra com chave de acesso."
            : `Mínimo ${PASSWORD_MIN_LENGTH} caracteres. A sessão neste dispositivo mantém-se; as outras são terminadas.`}
        </p>
        <form onSubmit={onChangePassword} className="space-y-4" noValidate>
          <div className="space-y-2">
            <FieldLabel htmlFor="perfil-current" required>
              Palavra-passe atual
            </FieldLabel>
            <PasswordInput
              id="perfil-current"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
              required
              hideSignal={passwordHideSignal}
              aria-invalid={passwordFieldErrors.current ? true : undefined}
              aria-describedby={passwordFieldErrors.current ? "perfil-current-err" : undefined}
            />
            <FieldError id="perfil-current-err">{passwordFieldErrors.current}</FieldError>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="perfil-new" required>
              Nova palavra-passe
            </FieldLabel>
            <PasswordInput
              id="perfil-new"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              autoComplete="new-password"
              minLength={PASSWORD_MIN_LENGTH}
              required
              hideSignal={passwordHideSignal}
              aria-invalid={passwordFieldErrors.next ? true : undefined}
              aria-describedby={
                [passwordFieldErrors.next ? "perfil-new-err" : null, next ? "perfil-strength" : null]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
            />
            {next ? (
              <FieldHint id="perfil-strength">{passwordStrengthLabel(pwdStrength)}</FieldHint>
            ) : null}
            <FieldError id="perfil-new-err">{passwordFieldErrors.next}</FieldError>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="perfil-confirm" required>
              Confirmar nova palavra-passe
            </FieldLabel>
            <PasswordInput
              id="perfil-confirm"
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              autoComplete="new-password"
              minLength={PASSWORD_MIN_LENGTH}
              required
              hideSignal={passwordHideSignal}
              aria-invalid={passwordFieldErrors.confirm ? true : undefined}
              aria-describedby={
                [
                  passwordFieldErrors.confirm ? "perfil-confirm-err" : null,
                  confirmPwd ? "perfil-match" : null,
                ]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
            />
            {confirmPwd ? (
              <FieldHint id="perfil-match">
                {pwdMatch ? "As palavras-passe coincidem." : "As palavras-passe ainda não coincidem."}
              </FieldHint>
            ) : null}
            <FieldError id="perfil-confirm-err">{passwordFieldErrors.confirm}</FieldError>
          </div>
          {passwordError && (
            <p className="text-sm text-red-300" role="alert">
              {passwordError}
            </p>
          )}
          <Button type="submit" disabled={savingPassword}>
            {savingPassword ? "A guardar..." : "Alterar palavra-passe"}
          </Button>
        </form>
      </section>

      <section id="passkeys" className={`${SECTION} scroll-mt-24`} aria-labelledby="perfil-passkeys">
        <h2 id="perfil-passkeys" className="font-display text-2xl">
          Chaves de acesso
        </h2>
        <p className="text-sm text-muted">
          Usa Windows Hello, Touch ID, Face ID ou uma chave de segurança para entrar sem
          palavra-passe.
        </p>

        <div className="space-y-2">
          <Label htmlFor="perfil-passkey-name">Nome do dispositivo (opcional)</Label>
          <Input
            id="perfil-passkey-name"
            value={passkeyName}
            onChange={(e) => setPasskeyName(e.target.value)}
            placeholder="Portátil Pedro"
          />
          <Button type="button" disabled={passkeyBusy} onClick={() => void onAddPasskey()}>
            Registar chave de acesso
          </Button>
        </div>

        {!removable && passkeys.length > 0 && (
          <p className="text-sm text-amber-200">{LAST_PASSKEY_BLOCK_MESSAGE}</p>
        )}
        {passkeyError && (
          <p className="text-sm text-red-300" role="alert">
            {passkeyError}
          </p>
        )}

        <ul className="space-y-2">
          {passkeys.map((pk) => {
            const date = formatPasskeyDate(
              pk.createdAt instanceof Date ? pk.createdAt.toISOString() : pk.createdAt,
            );
            const editing = editingId === pk.id;
            return (
              <li
                key={pk.id}
                className="flex flex-col gap-3 border border-line bg-ink/40 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                {editing ? (
                  <div className="flex-1 space-y-2">
                    <Label htmlFor={`pk-rename-${pk.id}`}>Novo nome</Label>
                    <Input
                      id={`pk-rename-${pk.id}`}
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      maxLength={80}
                    />
                  </div>
                ) : (
                  <div>
                    <p className="font-semibold">{pk.name || "Chave de acesso"}</p>
                    <p className="text-xs text-muted">
                      {[pk.deviceType, date && `Criada em ${date}`].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                )}
                <div className="flex shrink-0 gap-2">
                  {editing ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        disabled={passkeyBusy}
                        onClick={() => void onRenamePasskey(pk.id)}
                      >
                        Guardar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                      >
                        Cancelar
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={passkeyBusy}
                        onClick={() => {
                          setEditingId(pk.id);
                          setEditingName(pk.name ?? "");
                        }}
                      >
                        Renomear
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={passkeyBusy || !removable}
                        title={removable ? undefined : LAST_PASSKEY_BLOCK_MESSAGE}
                        onClick={() => void onDeletePasskey(pk)}
                      >
                        Remover
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
          {!passkeys.length && (
            <li className="text-sm text-muted">Ainda sem chaves de acesso registadas.</li>
          )}
        </ul>
      </section>

      <DeviceNotifications className="scroll-mt-24" />
    </div>
  );
}
