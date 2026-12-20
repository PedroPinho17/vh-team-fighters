"use client";

import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, FieldLabel } from "@/components/ui/field";
import { PeopleCareerGate } from "@/components/admin/people-career-gate";
import { PersonMilestonesEditor } from "@/components/admin/person-milestones-editor";
import { PersonCredentialsEditor } from "@/components/admin/person-credentials-editor";
import { PersonCvEditor } from "@/components/admin/person-cv-editor";
import { isPeopleAthleteRole, maxCareerYear } from "@/lib/people-form";
import type { PeopleState } from "./use-people";

/**
 * Coaches: career data, milestones, credentials and CV.
 * Athletes: milestones only (Percurso on /lutadores), with the athlete copy.
 */
export function PersonCareerFields({ screen }: { screen: PeopleState }) {
  const {
    saving,
    run,
    showError,
    editingId,
    form,
    setForm,
    cvPdfKey,
    setCvPdfKey,
    milestones,
    setMilestones,
    credentials,
    setCredentials,
    fieldErrors,
    setFieldErrors,
    syncCareerLists,
  } = screen;
  if (isPeopleAthleteRole(form.role)) {
    return editingId ? (
      <PersonMilestonesEditor
        personId={editingId}
        items={milestones}
        onItemsChange={(next) => {
          setMilestones(next);
          syncCareerLists(editingId, { milestones: next });
        }}
        saving={saving}
        run={run}
        variant="athlete"
      />
    ) : (
      <p className="mt-6 border-t border-line pt-6 text-sm text-muted">
        Guarda o perfil primeiro para adicionar o percurso.
      </p>
    );
  }
  return (
    <PeopleCareerGate role={form.role}>
        <section
          className="mt-6 space-y-3 border-t border-line pt-6"
          aria-labelledby="people-career-title"
        >
          <h3 id="people-career-title" className="font-semibold text-cream">
            Dados de carreira
          </h3>
          <FieldLabel htmlFor="people-years">Anos de experiência</FieldLabel>
          <Input
            id="people-years"
            type="number"
            min={0}
            max={80}
            step={1}
            inputMode="numeric"
            value={form.yearsExperience}
            onChange={(e) => {
              setFieldErrors((prev) => {
                const { yearsExperience: _y, ...rest } = prev;
                return rest;
              });
              setForm((f) => ({ ...f, yearsExperience: e.target.value }));
            }}
            aria-invalid={fieldErrors.yearsExperience ? true : undefined}
            aria-describedby={
              fieldErrors.yearsExperience ? "people-years-err" : undefined
            }
          />
          <FieldError id="people-years-err">{fieldErrors.yearsExperience}</FieldError>
          <FieldLabel htmlFor="people-rank">Grau</FieldLabel>
          <Input
            id="people-rank"
            value={form.rank}
            onChange={(e) => setForm((f) => ({ ...f, rank: e.target.value }))}
            maxLength={120}
            aria-describedby="people-rank-hint"
            placeholder="ex.: cinto negro / dan"
          />
          <FieldHint id="people-rank-hint">Ex.: cinto negro / dan.</FieldHint>
          <FieldLabel htmlFor="people-founded">Ano de fundação</FieldLabel>
          <Input
            id="people-founded"
            type="number"
            min={1950}
            max={maxCareerYear()}
            step={1}
            inputMode="numeric"
            value={form.foundedYear}
            onChange={(e) => {
              setFieldErrors((prev) => {
                const { foundedYear: _f, ...rest } = prev;
                return rest;
              });
              setForm((f) => ({ ...f, foundedYear: e.target.value }));
            }}
            aria-invalid={fieldErrors.foundedYear ? true : undefined}
            aria-describedby={
              fieldErrors.foundedYear
                ? "people-founded-err people-founded-hint"
                : "people-founded-hint"
            }
          />
          <FieldError id="people-founded-err">{fieldErrors.foundedYear}</FieldError>
          <FieldHint id="people-founded-hint">
            Só para o fundador; mostrado no site quando preenchido.
          </FieldHint>
          <FieldLabel htmlFor="people-champions">Atletas campeões desde</FieldLabel>
          <Input
            id="people-champions"
            type="number"
            min={1950}
            max={maxCareerYear()}
            step={1}
            inputMode="numeric"
            value={form.championsSinceYear}
            onChange={(e) => {
              setFieldErrors((prev) => {
                const { championsSinceYear: _c, ...rest } = prev;
                return rest;
              });
              setForm((f) => ({ ...f, championsSinceYear: e.target.value }));
            }}
            aria-invalid={fieldErrors.championsSinceYear ? true : undefined}
            aria-describedby={
              fieldErrors.championsSinceYear ? "people-champions-err" : undefined
            }
          />
          <FieldError id="people-champions-err">{fieldErrors.championsSinceYear}</FieldError>
        </section>

        {editingId ? (
          <>
            <PersonMilestonesEditor
              personId={editingId}
              items={milestones}
              onItemsChange={(next) => {
                setMilestones(next);
                syncCareerLists(editingId, { milestones: next });
              }}
              saving={saving}
              run={run}
            />
            <PersonCredentialsEditor
              personId={editingId}
              items={credentials}
              onItemsChange={(next) => {
                setCredentials(next);
                syncCareerLists(editingId, { credentials: next });
              }}
              saving={saving}
              run={run}
            />
            <PersonCvEditor
              personId={editingId}
              cvPdfKey={cvPdfKey}
              onCvKeyChange={(key) => {
                setCvPdfKey(key);
                syncCareerLists(editingId, { cvPdfKey: key });
              }}
              saving={saving}
              run={run}
              showError={showError}
            />
          </>
        ) : (
          <p className="mt-6 border-t border-line pt-6 text-sm text-muted">
            Guarda o perfil primeiro para adicionar o percurso.
          </p>
        )}
    </PeopleCareerGate>
  );
}
