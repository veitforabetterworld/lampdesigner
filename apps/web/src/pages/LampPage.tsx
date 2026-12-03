import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Box, Download, Eye, EyeOff, GitFork, Lock, Pencil, RotateCw } from "lucide-react";
import { lampCount } from "@lampdesigner/lamp";
import {
  VeitAlert,
  VeitButton,
  VeitDeleteButton,
  VeitDescriptionList,
  VeitDescriptionRow,
  VeitIconButton,
  VeitSpinner,
  VeitStatusBadge,
  useVeitToast,
} from "@veit/react-controls";
import { adminApi, lampsApi, useAccount, type LampDetail } from "../api";
import { StarDisplay, StarInput } from "../components/Stars";
import { errorText } from "../errors";
import { LazyLampViewer } from "../features/viewer/LazyLampViewer";
import { useI18n } from "../i18n/I18nProvider";
import { Layout, linkClass } from "./Layout";

/** Eine Lampe groß in 3D, mit Bewertung, STL-Download, Remix und – für Besitzer und Admins – Verwalten. */
export function LampPage() {
  const { id = "" } = useParams();
  const { t } = useI18n();
  const [lamp, setLamp] = useState<LampDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAccount();

  const load = useCallback(() => {
    lampsApi.get(id).then(
      (data) => {
        setLamp(data);
        setError(null);
      },
      (e: unknown) => setError(errorText(e)),
    );
  }, [id]);
  // Nach An- oder Abmelden neu laden (eigene Bewertung, Rechte).
  useEffect(load, [load, user?.id]);

  return (
    <Layout>
      {error && !lamp && (
        <div className="mx-auto max-w-xl p-6">
          <VeitAlert>{error}</VeitAlert>
        </div>
      )}
      {!lamp && !error && (
        <div className="grid h-full place-items-center">
          <VeitSpinner size="lg" label={t("loading")} />
        </div>
      )}
      {lamp && <LampView lamp={lamp} onChange={setLamp} />}
    </Layout>
  );
}

function LampView({ lamp, onChange }: { lamp: LampDetail; onChange: (lamp: LampDetail) => void }) {
  const { t, tf, formatDate, formatNumber } = useI18n();
  const { user } = useAccount();
  const navigate = useNavigate();
  const toast = useVeitToast();
  const [rotate, setRotate] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [triangles, setTriangles] = useState(0);
  const [busy, setBusy] = useState(false);
  const p = lamp.params;
  const isPublic = lamp.visibility === "public" && !lamp.hidden;
  const canRate = user !== null && !lamp.is_own && isPublic;
  const remixPath = `/neu?remix=${lamp.id}`;

  const run = async (action: () => Promise<LampDetail | null>, done?: string) => {
    setBusy(true);
    try {
      const next = await action();
      if (next) onChange(next);
      if (done) toast.show("success", done);
    } catch (e) {
      toast.show("error", errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col lg:grid lg:h-full lg:grid-cols-3">
      <section className="relative aspect-square w-full sm:aspect-4/3 lg:col-span-2 lg:aspect-auto lg:h-full">
        <LazyLampViewer
          params={p}
          autoRotate={rotate}
          wireframe={wireframe}
          className="absolute inset-0"
          onBuilt={(info) => setTriangles(info.triangles)}
        />
        <div className="absolute bottom-3 right-3 flex gap-1 rounded-xl bg-card/80 p-1 shadow-sm backdrop-blur">
          <VeitIconButton
            variant="ghost"
            size="sm"
            aria-pressed={rotate}
            label={t("viewerRotate")}
            icon={<RotateCw className="size-4" />}
            onClick={() => setRotate((r) => !r)}
          />
          <VeitIconButton
            variant="ghost"
            size="sm"
            aria-pressed={wireframe}
            label={t("viewerWireframe")}
            icon={<Box className="size-4" />}
            onClick={() => setWireframe((w) => !w)}
          />
        </div>
      </section>

      <aside className="flex flex-col gap-6 border-border p-5 sm:p-8 lg:overflow-auto lg:border-l">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-1.5">
            {lamp.visibility === "private" && (
              <VeitStatusBadge variant="neutral" icon={<Lock className="size-3" />}>
                {t("visibilityPrivate")}
              </VeitStatusBadge>
            )}
            {lamp.hidden && (
              <VeitStatusBadge variant="warning" icon={<EyeOff className="size-3" />}>
                {t("lampHidden")}
              </VeitStatusBadge>
            )}
            {lamp.legacy && <VeitStatusBadge variant="info">{t("legacyBadge")}</VeitStatusBadge>}
          </div>
          <h1 className="m-0 text-2xl font-semibold tracking-tight sm:text-3xl">{lamp.name}</h1>
          <p className="m-0 text-sm text-muted-foreground">
            {tf("byAuthorOn", { name: lamp.author.name, date: formatDate(lamp.created_at) })}
          </p>
          {lamp.remix_of && (
            <p className="m-0 flex items-center gap-1.5 text-sm text-muted-foreground">
              <GitFork className="size-3.5" aria-hidden />
              {t("remixOf")}{" "}
              {lamp.remix_of.available && lamp.remix_of.id ? (
                <Link to={`/lampe/${lamp.remix_of.id}`} className={linkClass}>
                  {lamp.remix_of.name}
                </Link>
              ) : (
                <span>{lamp.remix_of.name}</span>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <StarDisplay average={lamp.rating.average} count={lamp.rating.count} size="md" />
          {canRate && (
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{lamp.my_rating ? t("ratingYours") : t("ratingAsk")}</span>
              <StarInput
                value={lamp.my_rating}
                disabled={busy}
                onChange={(stars) =>
                  void run(() => (stars === null ? lampsApi.unrate(lamp.id) : lampsApi.rate(lamp.id, stars)), stars ? t("ratingSaved") : t("ratingRemoved"))
                }
              />
            </div>
          )}
          {!user && isPublic && (
            <Link to={`/anmelden?next=${encodeURIComponent(`/lampe/${lamp.id}`)}`} className={`text-sm ${linkClass}`}>
              {t("ratingLogin")}
            </Link>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <VeitButton asChild size="lg">
            <a href={lampsApi.stlUrl(lamp.id)} download className="no-underline">
              <Download className="size-4" aria-hidden />
              {t("downloadStl")}
            </a>
          </VeitButton>
          <p className="m-0 text-xs text-muted-foreground">{p.border > 0 ? t("stlHint") : t("stlHintThin")}</p>
          <div className="flex flex-wrap gap-2">
            {(isPublic || lamp.is_own) && (
              <VeitButton variant="secondary" onClick={() => navigate(user ? remixPath : `/anmelden?next=${encodeURIComponent(remixPath)}`)}>
                <GitFork className="size-4" aria-hidden />
                {t("remix")}
              </VeitButton>
            )}
            {lamp.is_own && (
              <VeitButton variant="secondary" onClick={() => navigate(`/lampe/${lamp.id}/bearbeiten`)}>
                <Pencil className="size-4" aria-hidden />
                {t("edit")}
              </VeitButton>
            )}
          </div>
        </div>

        <VeitDescriptionList>
          <VeitDescriptionRow label={t("specHeight")} value={tf("mm", { value: formatNumber(p.height) })} />
          <VeitDescriptionRow label={t("specRadius")} value={tf("mm", { value: formatNumber(p.radius) })} />
          <VeitDescriptionRow label={t("specBorder")} value={tf("mm", { value: formatNumber(p.border, 2) })} />
          <VeitDescriptionRow label={t("specLamps")} value={lampCount(p)} />
          <VeitDescriptionRow label={t("specModulations")} value={p.modulations.length} />
          {triangles > 0 && <VeitDescriptionRow label={t("specTriangles")} value={formatNumber(triangles, 0)} />}
        </VeitDescriptionList>

        {(lamp.is_own || user?.is_admin) && (
          <div className="mt-auto flex flex-wrap gap-2 border-t border-border pt-5">
            {user?.is_admin && (
              <VeitButton
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => void run(() => adminApi.setHidden(lamp.id, !lamp.hidden), lamp.hidden ? t("adminShown") : t("adminHiddenDone"))}
              >
                {lamp.hidden ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
                {lamp.hidden ? t("adminShow") : t("adminHide")}
              </VeitButton>
            )}
            <VeitDeleteButton
              className="btn-sm"
              disabled={busy}
              deleteConfirm={{
                title: t("deleteTitle"),
                message: tf("deleteText", { name: lamp.name }),
                confirmLabel: t("delete"),
                cancelLabel: t("cancel"),
                destructive: true,
              }}
              onClick={() =>
                void run(async () => {
                  await lampsApi.remove(lamp.id);
                  navigate(lamp.is_own ? "/meine-lampen" : "/", { replace: true });
                  return null;
                }, t("deleted"))
              }
            >
              {t("delete")}
            </VeitDeleteButton>
          </div>
        )}
      </aside>
    </div>
  );
}
