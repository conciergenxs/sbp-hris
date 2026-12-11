import { createFileRoute } from "@tanstack/react-router";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { describeRequest } from "@/lib/app/describe";
import { CATEGORY_META, REQUEST_TYPES, myRequestPath } from "@/lib/app/requests";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { myRequests } from "@/lib/api/app";
import { resignationLastDay } from "@/lib/api/app-requests";
import {
  Header,
  ListGroup,
  ListRow,
  LiveStatus,
  Screen,
  ScreenBody,
  SkeletonList,
} from "@/components/mobile";

export const Route = createFileRoute("/app/ajukan")({ component: RequestHub });

/** Every request type as a full page: the same list as the (+) sheet, plus what's in flight. */
function RequestHub() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const pending = useApi(() => myRequests(me.id, { pendingOnly: true }), [me.id]);
  const main = REQUEST_TYPES.filter((r) => r.group === "main");
  const other = REQUEST_TYPES.filter((r) => r.group === "other");
  const row = (r: (typeof REQUEST_TYPES)[number]) => (
    <ListRow
      key={r.key}
      leading={<IllustratedTile name={r.art} size={40} />}
      title={t(r.labelKey)}
      to={r.to}
    />
  );
  return (
    <Screen
      header={<Header large title={t("req.ajukan.title")} backTo="/app" />}
      onRefresh={async () => {
        invalidate();
        await pending.reload();
      }}
    >
      <ScreenBody>
        <ListGroup>{main.map(row)}</ListGroup>
        <ListGroup title={t("request.other")}>
          {other.map(row)}
          <ListRow
            leading={<IllustratedTile name="loan" size={40} />}
            title={t("req.ajukan.loans")}
            to="/app/pinjaman"
          />
        </ListGroup>
        {!pending.data ? (
          <SkeletonList rows={2} />
        ) : pending.data.length > 0 ? (
          <ListGroup
            title={t("req.ajukan.waiting")}
            action={t("common.seeAll")}
            to="/app/kotak-masuk?tab=pengajuan"
          >
            {pending.data.slice(0, 4).map((item) => {
              const m = CATEGORY_META[item.category];
              const line =
                item.sourceKey === "emp-resign"
                  ? {
                      title: t("request.resign"),
                      subtitle: t("req.ajukan.lastDay", {
                        date: f.date(resignationLastDay(item.recordId) ?? item.submittedAt),
                      }),
                    }
                  : describeRequest(item, t, f);
              return (
                <ListRow
                  key={item.id}
                  leading={<IllustratedTile name={m.art} size={40} />}
                  title={line.title}
                  subtitle={line.subtitle}
                  to={myRequestPath(item)}
                  meta={<LiveStatus>{t("status.pending")}</LiveStatus>}
                />
              );
            })}
          </ListGroup>
        ) : null}
      </ScreenBody>
    </Screen>
  );
}
