import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Box, Download, Eye, EyeOff, GitFork, Pencil, RotateCw } from "lucide-react";
import { lampCount } from "@lampdesigner/lamp";
import {
  VeitBackButton,
  VeitButton,
  VeitDeleteButton,
  VeitDescriptionList,
  VeitDescriptionRow,
  VeitPageActionBar,
  VeitPageHeader,
  VeitPanel,
  VeitRating,
  VeitRatingInput,
  VeitSpinner,
  VeitStage,
  VeitStatusBadge,
  VeitToolbar,
  VeitWorkspace,
  useVeitToast,
} from "@veit/react-controls";
import { adminApi, authClient, lampsApi, useAccount, type LampDetail } from "../api";
import { LampStatusBadges } from "../components/LampCard";
import { errorText } from "../errors";
import { LampEmpty } from "../features/lamps/LampGrid";
import { LazyLampViewer } from "../features/viewer/LazyLampViewer";
import { useI18n } from "../i18n";
import { Layout, linkClass } from "./Layout";

/** Eine Lampe groß in 3D, mit Bewertung, STL-Download, Remix und – für Besitzer und Admins – Verwalten. */
export function LampPage() {
  const { id = "" } = useParams();
  const { t } = useI18n();
  const navigate = useNavigate();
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
        <LampEmpty
          title={t("lampNotFound")}
          description={error}
          actions={
            <VeitButton variant="secondary" onClick={() => navigate("/")}>
              {t("navGallery")}
            </VeitButton>
          }
        />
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
  const { t, tf, formatDate, formatNumber, locale } = useI18n();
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
  const canManage = lamp.is_own || Boolean(user?.is_admin);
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

  const stage = (
    <VeitStage
      locale={locale}
      bottomEnd={
        <VeitToolbar
          floating
          ariaLabel={t("stageTools")}
          locale={locale}
          items={[
            { id: "rotate", icon: <RotateCw />, label: t("viewerRotate"), pressed: rotate, onClick: () => setRotate((r) => !r) },
            { id: "wireframe", icon: <Box />, label: t("viewerWireframe"), pressed: wireframe, onClick: () => setWireframe((w) => !w) },
          ]}
        />
      }
    >
      <LazyLampViewer params={p} autoRotate={rotate} wireframe={wireframe} className="absolute inset-0" onBuilt={(info) => setTriangles(info.triangles)} />
    </VeitStage>
  );

  const inspector = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {/* Zurück vor dem Titel, Abzeichen neben ihm: keine eigene Zeile über dem Kopf */}
        <VeitPageHeader
          leading={<VeitBackButton onBack={() => navigate("/")} ariaLabel={t("backToGallery")} />}
          badge={
            lamp.visibility === "private" || lamp.hidden || lamp.legacy ? (
              <>
                <LampStatusBadges lamp={lamp} />
                {lamp.legacy && <VeitStatusBadge variant="info">{t("legacyBadge")}</VeitStatusBadge>}
              </>
            ) : undefined
          }
          title={lamp.name}
          description={tf("byAuthorOn", { name: lamp.author.name, date: formatDate(lamp.created_at) })}
          locale={locale}
        />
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

      <VeitPanel title={t("ratingTitle")} headingLevel={2}>
        <div className="flex flex-col gap-2">
          <VeitRating value={lamp.rating.average} count={lamp.rating.count} size="md" locale={locale} />
          {canRate && (
            <>
              <span className="text-sm text-muted-foreground">{lamp.my_rating ? t("ratingYours") : t("ratingAsk")}</span>
              <VeitRatingInput
                value={lamp.my_rating}
                disabled={busy}
                ariaLabel={t("ratingAsk")}
                locale={locale}
                onChange={(stars) =>
                  void run(() => (stars === null ? lampsApi.unrate(lamp.id) : lampsApi.rate(lamp.id, stars)), stars ? t("ratingSaved") : t("ratingRemoved"))
                }
              />
            </>
          )}
          {!user && isPublic && (
            <a href={authClient.loginUrl(`/lampe/${lamp.id}`)} className={`text-sm ${linkClass}`}>
              {t("ratingLogin")}
            </a>
          )}
        </div>
      </VeitPanel>

      <VeitPanel title={t("specsTitle")} headingLevel={2}>
        <VeitDescriptionList>
          <VeitDescriptionRow label={t("specHeight")} value={tf("mm", { value: formatNumber(p.height) })} />
          <VeitDescriptionRow label={t("specRadius")} value={tf("mm", { value: formatNumber(p.radius) })} />
          <VeitDescriptionRow label={t("specBorder")} value={tf("mm", { value: formatNumber(p.border, 2) })} />
          <VeitDescriptionRow label={t("specLamps")} value={lampCount(p)} />
          <VeitDescriptionRow label={t("specModulations")} value={p.modulations.length} />
          {triangles > 0 && <VeitDescriptionRow label={t("specTriangles")} value={formatNumber(triangles, 0)} />}
        </VeitDescriptionList>
      </VeitPanel>

      {canManage && (
        <VeitPanel title={t("manageTitle")} headingLevel={2}>
          <div className="flex flex-wrap gap-2">
            {lamp.is_own && (
              <VeitButton variant="secondary" onClick={() => navigate(`/lampe/${lamp.id}/bearbeiten`)}>
                <Pencil className="size-4" aria-hidden />
                {t("edit")}
              </VeitButton>
            )}
            {user?.is_admin && (
              <VeitButton
                variant="secondary"
                disabled={busy}
                onClick={() => void run(() => adminApi.setHidden(lamp.id, !lamp.hidden), lamp.hidden ? t("adminShown") : t("adminHiddenDone"))}
              >
                {lamp.hidden ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />}
                {lamp.hidden ? t("adminShow") : t("adminHide")}
              </VeitButton>
            )}
            <VeitDeleteButton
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
        </VeitPanel>
      )}
    </div>
  );

  // Hauptaktion immer unten im Inspector, kompakt klebend in der Daumenzone.
  const actions = (
    <VeitPageActionBar
      align="stretch"
      locale={locale}
      notice={p.border > 0 ? t("stlHint") : t("stlHintThin")}
      secondary={
        isPublic || lamp.is_own ? (
          <VeitButton variant="secondary" onClick={() => (user ? navigate(remixPath) : window.location.assign(authClient.loginUrl(remixPath)))}>
            <GitFork className="size-4" aria-hidden />
            {t("remix")}
          </VeitButton>
        ) : undefined
      }
      primary={
        <VeitButton asChild>
          <a href={lampsApi.stlUrl(lamp.id)} download className="no-underline">
            <Download className="size-4" aria-hidden />
            {t("downloadStl")}
          </a>
        </VeitButton>
      }
    />
  );

  return (
    <VeitWorkspace
      surfaceMode="top"
      stage={{ compact: "static" }}
      surface={stage}
      end={{ ariaLabel: t("lampDetails"), compact: "inline", content: inspector }}
      footer={actions}
      footerIn="end"
      locale={locale}
    />
  );
}
