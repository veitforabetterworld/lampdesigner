import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Box, GitFork, LogIn, RotateCcw, Save } from "lucide-react";
import { defaultLampParams, estimateTriangles, lampParamsSchema } from "@lampdesigner/lamp";
import { ChoiceButton, VeitAlert, VeitButton, VeitIconButton, VeitSpinner, useVeitToast } from "@veit/react-controls";
import { authClient, lampsApi, useAccount, type LampDetail } from "../api";
import { errorText } from "../errors";
import { EditorPanel, type EditorState } from "../features/editor/EditorPanel";
import { Group } from "../features/editor/fields";
import { STEP_LABEL, STEPS, StepEditor, type Step } from "../features/editor/StepEditor";
import type { LampViewerHandle } from "../features/viewer/LampViewer";
import { LazyLampViewer } from "../features/viewer/LazyLampViewer";
import { useI18n } from "../i18n";
import { Layout, linkClass, SignedIn } from "./Layout";

/**
 * Neue Lampe (/neu), Remix (/neu?remix=<id>) oder Bearbeiten (/lampe/<id>/bearbeiten). Neu und Remix gehen ohne
 * Anmeldung: erst beim Speichern geht es zum Konto, der Entwurf wartet so lange im sessionStorage (?entwurf=1 holt ihn
 * zurück). Bearbeiten braucht die Anmeldung, weil nur die eigene Lampe geht.
 */
export function EditorPage() {
  const { id } = useParams();
  if (id) {
    return (
      <SignedIn>
        <Editor />
      </SignedIn>
    );
  }
  return (
    <Layout>
      <Editor />
    </Layout>
  );
}

const DRAFT_KEY = "lampdesigner-draft";

function readDraft(): EditorState | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(DRAFT_KEY);
    const draft = JSON.parse(raw) as EditorState;
    return lampParamsSchema.safeParse(draft.params).success ? draft : null;
  } catch {
    return null;
  }
}

function writeDraft(state: EditorState): void {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(state));
  } catch {
    /* privates Fenster: dann ohne Entwurf */
  }
}

type Source = { state: EditorState; remix: LampDetail | null; editing: LampDetail | null; restored: boolean };

function Editor() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const remixId = search.get("remix");
  const fromDraft = search.get("entwurf") === "1";
  const { t, tf } = useI18n();
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSource(null);
    setError(null);
    const draft = fromDraft ? readDraft() : null;
    const fromId = id ?? remixId;
    if (!fromId) {
      setSource({ state: draft ?? { name: "", visibility: "public", params: defaultLampParams() }, remix: null, editing: null, restored: Boolean(draft) });
      return;
    }
    lampsApi.get(fromId).then(
      (lamp) => {
        if (id) {
          if (!lamp.is_own) {
            setError(t("errNotOwner"));
            return;
          }
          setSource({ state: { name: lamp.name, visibility: lamp.visibility, params: lamp.params }, remix: null, editing: lamp, restored: false });
        } else {
          setSource({
            state: draft ?? { name: tf("remixName", { name: lamp.name }).slice(0, 80), visibility: "public", params: structuredClone(lamp.params) },
            remix: lamp,
            editing: null,
            restored: Boolean(draft),
          });
        }
      },
      (e: unknown) => setError(errorText(e)),
    );
  }, [id, remixId, fromDraft, t, tf]);

  if (error) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <VeitAlert>{error}</VeitAlert>
      </div>
    );
  }
  if (!source) {
    return (
      <div className="grid h-full place-items-center">
        <VeitSpinner size="lg" label={t("loading")} />
      </div>
    );
  }
  return <EditorView key={`${id ?? ""}-${remixId ?? ""}`} source={source} />;
}

function EditorView({ source }: { source: Source }) {
  const { t, tf, formatNumber } = useI18n();
  const navigate = useNavigate();
  const toast = useVeitToast();
  const { user } = useAccount();
  const viewer = useRef<LampViewerHandle>(null);
  const [state, setState] = useState<EditorState>(source.state);
  // Ein wiederhergestellter Entwurf war fertig zum Speichern: gleich beim letzten Schritt weitermachen
  const [step, setStep] = useState<Step>(source.restored ? "done" : source.editing ? "done" : "form");
  const [wireframe, setWireframe] = useState(false);
  const [triangles, setTriangles] = useState(0);
  const [tooComplex, setTooComplex] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const valid = useMemo(() => lampParamsSchema.safeParse(state.params).success && state.name.trim().length > 0, [state]);
  const estimate = useMemo(() => estimateTriangles(state.params, { minBorder: 0.6 }), [state.params]);
  const dirty = JSON.stringify(state) !== JSON.stringify(source.state);
  const index = STEPS.indexOf(step);
  const last = index === STEPS.length - 1;

  useEffect(() => {
    if (source.restored) toast.show("success", t("draftRestored"));
  }, [source.restored, toast, t]);

  const signInToSave = () => {
    writeDraft(state);
    const params = new URLSearchParams({ entwurf: "1" });
    if (source.remix) params.set("remix", source.remix.id);
    window.location.assign(authClient.loginUrl(`/neu?${params.toString()}`));
  };

  const save = async () => {
    if (!user) {
      signInToSave();
      return;
    }
    setBusy(true);
    setSaveError(null);
    try {
      const input = { name: state.name.trim(), visibility: state.visibility, params: state.params };
      const saved = source.editing
        ? await lampsApi.update(source.editing.id, input)
        : await lampsApi.create({ ...input, remix_of: source.remix?.id ?? null });
      // Die Vorschau zeigt nach dem letzten Regler kurz noch den alten Stand; erst danach das Bild aufnehmen.
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        const image = await viewer.current?.capturePreview();
        if (image) await lampsApi.uploadPreview(saved.id, image);
      } catch {
        toast.show("warning", t("previewFailed"));
      }
      toast.show("success", t("saved"));
      navigate(`/lampe/${saved.id}`, { replace: Boolean(source.editing) });
    } catch (e) {
      setSaveError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col lg:h-full lg:flex-row">
      {/* Auf schmalen Bildschirmen bleibt die Vorschau oben stehen, damit man beim Regeln die Lampe sieht */}
      <div className="sticky top-0 z-10 shrink-0 bg-background px-3 pt-3 sm:px-5 sm:pt-5 lg:static lg:flex lg:flex-1 lg:pb-5">
      <section className="relative h-64 overflow-hidden rounded-3xl bg-(--stage) sm:h-96 lg:h-auto lg:flex-1">
        <LazyLampViewer
          ref={viewer}
          params={state.params}
          wireframe={wireframe}
          className="absolute inset-0"
          onBuilt={(info) => {
            setTriangles(info.triangles);
            setTooComplex(info.tooComplex);
          }}
        />
        <div className="absolute left-3 top-3 rounded-full bg-card/85 px-3 py-1 text-xs tabular-nums text-muted-foreground shadow-sm backdrop-blur">
          {tooComplex ? t("viewerTooComplex") : tf("triangles", { count: formatNumber(triangles, 0) })}
        </div>
        <div className="absolute bottom-3 right-3 flex gap-1 rounded-full bg-card/85 p-1 shadow-sm backdrop-blur">
          <VeitIconButton
            variant="ghost"
            size="sm"
            aria-pressed={wireframe}
            label={t("viewerWireframe")}
            icon={<Box className="size-4" />}
            onClick={() => setWireframe((w) => !w)}
          />
          <VeitIconButton
            variant="ghost"
            size="sm"
            label={t("reset")}
            icon={<RotateCcw className="size-4" />}
            disabled={!dirty}
            onClick={() => setState(source.state)}
          />
        </div>
      </section>
      </div>

      <aside className="flex flex-1 flex-col lg:w-xl lg:flex-none lg:overflow-auto">
        <div className="flex flex-col gap-5 px-4 pt-4 sm:px-6 lg:pl-1 lg:pt-5">
          <div className="flex flex-col gap-1">
            <h1 className="m-0 font-display text-2xl font-semibold tracking-tight">
              {source.editing ? t("editorEditTitle") : source.remix ? t("editorRemixTitle") : t("editorNewTitle")}
            </h1>
            {source.remix && (
              <p className="m-0 flex items-center gap-1.5 text-sm text-muted-foreground">
                <GitFork className="size-3.5" aria-hidden />
                {t("remixOf")}{" "}
                <Link to={`/lampe/${source.remix.id}`} className={linkClass}>
                  {source.remix.name}
                </Link>
              </p>
            )}
            {!source.editing && !source.remix && <p className="m-0 text-sm text-muted-foreground">{t("editorNewIntro")}</p>}
          </div>

          <nav aria-label={t("stepsLabel")} className="grid grid-cols-4 gap-1.5">
            {STEPS.map((s, i) => (
              <ChoiceButton
                key={s}
                active={s === step}
                variant="filled"
                aria-current={s === step ? "step" : undefined}
                onClick={() => setStep(s)}
                className="flex min-h-12 flex-col items-center justify-center gap-0.5 sm:flex-row sm:gap-1.5"
              >
                <span className="font-display tabular-nums">{i + 1}</span>
                {t(STEP_LABEL[s])}
              </ChoiceButton>
            ))}
          </nav>

          {estimate > 1_500_000 && <VeitAlert variant="warning">{t("tooComplexHint")}</VeitAlert>}

          <StepEditor step={step} state={state} onChange={setState} />

          <Group title={t("expertSettings")} subtitle={t("expertSettingsHint")}>
            <EditorPanel state={state} onChange={setState} />
          </Group>
        </div>

        <div className="sticky bottom-0 mt-auto flex flex-col gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:px-6 lg:pl-1">
          {saveError && <VeitAlert>{saveError}</VeitAlert>}
          <div className="flex items-center gap-2">
            <VeitButton variant="secondary" size="lg" className="rounded-full" disabled={index === 0 || busy} onClick={() => setStep(STEPS[index - 1])}>
              {t("stepBack")}
            </VeitButton>
            {last ? (
              <VeitButton size="lg" className="flex-1 rounded-full" disabled={busy || !valid} onClick={() => void save()}>
                {user ? <Save className="size-4" aria-hidden /> : <LogIn className="size-4" aria-hidden />}
                {busy ? t("saving") : user ? t("save") : t("signInToSave")}
              </VeitButton>
            ) : (
              <VeitButton size="lg" className="flex-1 rounded-full" onClick={() => setStep(STEPS[index + 1])}>
                {tf("stepNext", { step: t(STEP_LABEL[STEPS[index + 1]]) })}
              </VeitButton>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
