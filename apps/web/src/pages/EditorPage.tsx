import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Box, GitFork, RotateCcw, Save } from "lucide-react";
import { defaultLampParams, estimateTriangles, lampParamsSchema } from "@lampdesigner/lamp";
import { VeitAlert, VeitButton, VeitIconButton, VeitSpinner, useVeitToast } from "@veit/react-controls";
import { lampsApi, useAccount, type LampDetail } from "../api";
import { errorText } from "../errors";
import { EditorPanel, type EditorState } from "../features/editor/EditorPanel";
import type { LampViewerHandle } from "../features/viewer/LampViewer";
import { LazyLampViewer } from "../features/viewer/LazyLampViewer";
import { useI18n } from "../i18n/I18nProvider";
import { linkClass, SignedIn } from "./Layout";

/** Neue Lampe (/neu), Remix (/neu?remix=<id>) oder Bearbeiten (/lampe/<id>/bearbeiten). */
export function EditorPage() {
  return (
    <SignedIn>
      <Editor />
    </SignedIn>
  );
}

type Source = { state: EditorState; remix: LampDetail | null; editing: LampDetail | null };

function Editor() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const remixId = search.get("remix");
  const { t, tf } = useI18n();
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSource(null);
    setError(null);
    const fromId = id ?? remixId;
    if (!fromId) {
      setSource({ state: { name: "", visibility: "public", params: defaultLampParams() }, remix: null, editing: null });
      return;
    }
    lampsApi.get(fromId).then(
      (lamp) => {
        if (id) {
          if (!lamp.is_own) {
            setError(t("errNotOwner"));
            return;
          }
          setSource({ state: { name: lamp.name, visibility: lamp.visibility, params: lamp.params }, remix: null, editing: lamp });
        } else {
          setSource({
            state: { name: tf("remixName", { name: lamp.name }).slice(0, 80), visibility: "public", params: structuredClone(lamp.params) },
            remix: lamp,
            editing: null,
          });
        }
      },
      (e: unknown) => setError(errorText(e)),
    );
  }, [id, remixId, t, tf]);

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
  const { user } = useAccount();
  const navigate = useNavigate();
  const toast = useVeitToast();
  const viewer = useRef<LampViewerHandle>(null);
  const [state, setState] = useState<EditorState>(source.state);
  const [wireframe, setWireframe] = useState(false);
  const [triangles, setTriangles] = useState(0);
  const [tooComplex, setTooComplex] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const valid = useMemo(() => lampParamsSchema.safeParse(state.params).success && state.name.trim().length > 0, [state]);
  const estimate = useMemo(() => estimateTriangles(state.params, { minBorder: 0.6 }), [state.params]);
  const dirty = JSON.stringify(state) !== JSON.stringify(source.state);
  const unverified = user !== null && user.email_verified_at === null;

  const save = async () => {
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
        const image = await viewer.current?.capture();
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
    <div className="flex min-h-full flex-col lg:grid lg:h-full lg:grid-cols-5">
      <section className="sticky top-0 z-10 aspect-4/3 w-full shrink-0 border-b border-border lg:relative lg:col-span-3 lg:aspect-auto lg:h-full lg:border-b-0">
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
        <div className="absolute left-3 top-3 rounded-lg bg-card/80 px-2.5 py-1 text-xs tabular-nums text-muted-foreground shadow-sm backdrop-blur">
          {tooComplex ? t("viewerTooComplex") : tf("triangles", { count: formatNumber(triangles, 0) })}
        </div>
        <div className="absolute bottom-3 right-3 flex gap-1 rounded-xl bg-card/80 p-1 shadow-sm backdrop-blur">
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

      <aside className="flex flex-col gap-4 px-4 pt-4 sm:px-6 sm:pt-6 lg:col-span-2 lg:overflow-auto lg:border-l lg:border-border">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-xl font-semibold tracking-tight">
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

        {unverified && <VeitAlert variant="warning">{t("verifyHint")}</VeitAlert>}
        {estimate > 1_500_000 && <VeitAlert variant="warning">{t("tooComplexHint")}</VeitAlert>}

        <EditorPanel state={state} onChange={setState} />

        <div className="sticky bottom-0 -mx-4 mt-2 flex flex-col gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
          {saveError && <VeitAlert>{saveError}</VeitAlert>}
          <div className="flex items-center justify-end gap-2">
            <VeitButton variant="secondary" disabled={busy} onClick={() => navigate(source.editing ? `/lampe/${source.editing.id}` : "/meine-lampen")}>
              {t("cancel")}
            </VeitButton>
            <VeitButton disabled={busy || !valid} onClick={() => void save()}>
              <Save className="size-4" aria-hidden />
              {busy ? t("saving") : t("save")}
            </VeitButton>
          </div>
        </div>
      </aside>
    </div>
  );
}
