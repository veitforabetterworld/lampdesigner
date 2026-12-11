import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Box, GitFork, LogIn, RotateCcw, Save } from "lucide-react";
import { defaultLampParams, estimateTriangles, lampParamsSchema } from "@lampdesigner/lamp";
import {
  VeitAlert,
  VeitButton,
  VeitPageActionBar,
  VeitSpinner,
  VeitStage,
  VeitStagePanel,
  VeitStepper,
  VeitStepperSwipeArea,
  VeitTabBar,
  VeitToolbar,
  VeitWorkspace,
  useVeitContainerStageContext,
  useVeitStepperNav,
  useVeitToast,
} from "@veit/react-controls";
import { authClient, lampsApi, useAccount, type LampDetail } from "../api";
import { errorText } from "../errors";
import { EditorPanel, type EditorState } from "../features/editor/EditorPanel";
import { readEditorMode, writeEditorMode, type EditorMode } from "../features/editor/editorMode";
import { STEP_LABEL, STEPS, StepEditor, type Step } from "../features/editor/StepEditor";
import { LampEmpty } from "../features/lamps/LampGrid";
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
  const navigate = useNavigate();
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
      <LampEmpty
        title={t("lampNotFound")}
        description={error}
        actions={
          <VeitButton variant="secondary" onClick={() => navigate("/")}>
            {t("navGallery")}
          </VeitButton>
        }
      />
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

/** Einleitung nur ab mittlerer Breite; kompakt zählt jeder Pixel unter der Bühne. */
function Intro({ children }: { children: string }) {
  const stage = useVeitContainerStageContext();
  if (stage === "compact") return null;
  return <p className="m-0 text-sm text-muted-foreground">{children}</p>;
}

function EditorView({ source }: { source: Source }) {
  const { t, tf, formatNumber, locale } = useI18n();
  const navigate = useNavigate();
  const toast = useVeitToast();
  const { user } = useAccount();
  const viewer = useRef<LampViewerHandle>(null);
  const [state, setState] = useState<EditorState>(source.state);
  // Ein wiederhergestellter Entwurf war fertig zum Speichern; Bearbeiten startet ebenfalls beim letzten Schritt.
  const [step, setStep] = useState<Step>(source.restored || source.editing ? "done" : "form");
  const [mode, setModeState] = useState<EditorMode>(() => readEditorMode());
  const [wireframe, setWireframe] = useState(false);
  const [triangles, setTriangles] = useState(0);
  const [tooComplex, setTooComplex] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const valid = useMemo(() => lampParamsSchema.safeParse(state.params).success && state.name.trim().length > 0, [state]);
  const estimate = useMemo(() => estimateTriangles(state.params, { minBorder: 0.6 }), [state.params]);
  const dirty = JSON.stringify(state) !== JSON.stringify(source.state);
  const steps = useMemo(() => STEPS.map((id) => ({ id, label: t(STEP_LABEL[id]) })), [t]);
  const nav = useVeitStepperNav(steps, step, setStep);
  const done = step === "done";
  const expert = mode === "expert";

  const setMode = (next: EditorMode) => {
    setModeState(next);
    writeEditorMode(next);
  };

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

  const stage = (
    <VeitStage
      locale={locale}
      topStart={<VeitStagePanel>{tooComplex ? t("viewerTooComplex") : tf("triangles", { count: formatNumber(triangles, 0) })}</VeitStagePanel>}
      bottomEnd={
        <VeitToolbar
          floating
          ariaLabel={t("stageTools")}
          locale={locale}
          items={[
            { id: "wireframe", icon: <Box />, label: t("viewerWireframe"), pressed: wireframe, onClick: () => setWireframe((w) => !w) },
            { id: "reset", icon: <RotateCcw />, label: t("reset"), disabled: !dirty, onClick: () => setState(source.state) },
          ]}
        />
      }
    >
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
    </VeitStage>
  );

  const modeSwitch = (
    <VeitTabBar<EditorMode>
      variant="segmented"
      semantics="choice"
      size="sm"
      value={mode}
      onChange={setMode}
      ariaLabel={t("modeLabel")}
      locale={locale}
      items={[
        { id: "simple", label: t("modeSimple") },
        { id: "expert", label: t("modeExpert") },
      ]}
    />
  );

  const inspector = (
    <div className="flex flex-col gap-5 p-4">
      {source.remix && (
        <p className="m-0 flex items-center gap-1.5 text-sm text-muted-foreground">
          <GitFork className="size-3.5" aria-hidden />
          {t("remixOf")}{" "}
          <Link to={`/lampe/${source.remix.id}`} className={linkClass}>
            {source.remix.name}
          </Link>
        </p>
      )}
      {!expert && !source.editing && !source.remix && <Intro>{t("editorNewIntro")}</Intro>}
      {!expert && <VeitStepper steps={steps} value={step} onChange={setStep} clickable locale={locale} />}
      {estimate > 1_500_000 && <VeitAlert variant="warning">{t("tooComplexHint")}</VeitAlert>}
      {expert && !done ? (
        <EditorPanel state={state} onChange={setState} />
      ) : (
        <VeitStepperSwipeArea steps={steps} value={step} onChange={setStep}>
          <StepEditor step={step} state={state} onChange={setState} />
        </VeitStepperSwipeArea>
      )}
    </div>
  );

  // Profi: Werte → Fertig; Einfach: die vier Schritte. Zurück fehlt am Anfang.
  const back = expert ? (done ? { onClick: () => setStep("form") } : undefined) : nav.canPrev ? { onClick: nav.prev } : undefined;
  const primary = done ? (
    <VeitButton disabled={busy || !valid} onClick={() => void save()}>
      {user ? <Save className="size-4" aria-hidden /> : <LogIn className="size-4" aria-hidden />}
      {busy ? t("saving") : user ? t("save") : t("signInToSave")}
    </VeitButton>
  ) : (
    <VeitButton onClick={expert ? () => setStep("done") : nav.next}>
      {tf("stepNext", { step: t(STEP_LABEL[expert ? "done" : STEPS[nav.index + 1]]) })}
    </VeitButton>
  );

  return (
    <VeitWorkspace
      surfaceMode="top"
      stage={{ compact: "sticky", expandable: true }}
      surface={stage}
      end={{
        title: source.editing ? t("editorEditTitle") : source.remix ? t("editorRemixTitle") : t("editorNewTitle"),
        actions: modeSwitch,
        ariaLabel: t("editorInspector"),
        compact: "inline",
        content: inspector,
      }}
      footer={<VeitPageActionBar align="stretch" locale={locale} error={saveError} back={back} primary={primary} />}
      footerIn="end"
      locale={locale}
    />
  );
}
