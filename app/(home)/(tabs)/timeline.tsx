'use no memo';
// ^ Colors here come from the live palette (C), which the React Compiler cannot see.
//   Without this line the screen would keep its old colors after a light or dark change.
import { useScheme } from '@/hooks/useScheme';
import { C } from '@/constants/theme';
import React, { useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { useAuthStore } from '@/store/auth.store';
import { useRouteStore } from '@/store/route.store';
import { AssignedRoute, JobTemplateType, RouteStop, StopProgress } from '@/types/route.types';
import {
  getDoneLabel,
  getFailLabel,
  getRouteLegLabel,
  getStopKind,
  getStopPassenger,
  getStopProgress,
  isStopFinished,
  StopKind,
} from '@/utils/shuttleRoute.utils';
import { formatTime } from '../_components/homeScreen.utils';

// ─── Design Tokens ────────────────────────────────────────────────────────────

function localIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function ChevronRight() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path d="M6 4l4 4-4 4" stroke={C.surface2} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function statusColor(status: StopProgress): string {
  if (status === 'completed') return C.green;
  if (status === 'failed') return C.red;
  if (status === 'skipped') return C.label;
  return C.amber;
}

function statusLabel(status: StopProgress, kind: StopKind, template?: JobTemplateType | null): string {
  if (status === 'completed') return getDoneLabel(kind, template);
  if (status === 'failed') return getFailLabel(kind, template);
  if (status === 'skipped') return 'Skipped';
  return 'Pending';
}

interface TimelineItem {
  route: AssignedRoute;
  stop: RouteStop;
}

export default function TimelineScreen() {
  useScheme();
  const { assignedRoute, allRoutes, fetchMyRoutes, selectRoute } = useRouteStore();
  const authTemplate = useAuthStore((s) => s.jobTemplate);

  useEffect(() => {
    if (allRoutes.length === 0) {
      fetchMyRoutes();
    }
  }, []);

  const today = new Date();
  const todayIso = localIsoDate(today);
  const dateLabel = today.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  const todayRoutes = allRoutes.filter(
    (r) => r.scheduled_date && r.scheduled_date.slice(0, 10) === todayIso,
  );
  const sourceRoutes =
    todayRoutes.length > 0
      ? todayRoutes
      : assignedRoute
        ? [assignedRoute]
        : allRoutes.slice(0, 1);

  const isShuttle =
    sourceRoutes.some((r) => r.job_template_type === 'worker_shuttle') ||
    authTemplate === 'worker_shuttle';

  const allItems: TimelineItem[] = sourceRoutes.flatMap((route) =>
    (route.stops ?? []).filter((s) => !!s.job).map((stop) => ({ route, stop })),
  );

  const doneItems = allItems
    .filter(({ stop }) => isStopFinished(stop))
    .sort((a, b) => {
      const aTime = a.stop.actual_departure_time || a.stop.actual_arrival_time || a.stop.job?.completed_at || '';
      const bTime = b.stop.actual_departure_time || b.stop.actual_arrival_time || b.stop.job?.completed_at || '';
      return bTime.localeCompare(aTime);
    });

  const totalStops = allItems.length;
  const completedCount = doneItems.filter(({ stop }) => getStopProgress(stop) === 'completed').length;
  const failedCount = doneItems.filter(({ stop }) => getStopProgress(stop) === 'failed').length;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={C.statusBar} backgroundColor="transparent" translucent />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* ── Header: date, title, and one honest line. A no-show is counted as a no-show, never as done. ── */}
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 }}>
          <Text style={{ fontSize: 13, lineHeight: 18, color: C.label, textTransform: 'uppercase', letterSpacing: 0.4 }}>{dateLabel}</Text>
          <Text style={{ fontSize: 34, fontWeight: '700', color: C.text, letterSpacing: 0.37, lineHeight: 41 }}>
            Activity
          </Text>
          {doneItems.length > 0 && (
            <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, marginTop: 4, fontVariant: ['tabular-nums'] }}>
              {[
                `${completedCount} ${isShuttle ? 'boarded or dropped off' : 'delivered'}`,
                failedCount > 0 ? `${failedCount} ${isShuttle ? (failedCount === 1 ? 'no-show' : 'no-shows') : 'failed'}` : null,
                `${Math.max(0, totalStops - doneItems.length)} to go`,
              ].filter(Boolean).join(' · ')}
            </Text>
          )}
        </View>

        {/* ── Timeline list ── */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
        >
          {doneItems.length === 0 ? (
            <View style={{ alignItems: 'center', paddingTop: 80, paddingHorizontal: 24 }}>
              <Text style={{ fontSize: 22, lineHeight: 28, fontWeight: '700', color: C.text, marginBottom: 6 }}>
                {isShuttle ? 'No activity yet' : 'No deliveries yet'}
              </Text>
              <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, textAlign: 'center' }}>
                {isShuttle
                  ? 'Each pickup and drop-off you record shows up here.'
                  : 'Each stop you complete shows up here.'}
              </Text>
            </View>
          ) : (
            <View style={{ backgroundColor: C.card, borderRadius: 16, overflow: 'hidden' }}>
              {doneItems.map(({ route, stop }, i) => {
                const tpl = route.job_template_type ?? authTemplate ?? 'pickup_delivery_job';
                const kind = getStopKind(stop, tpl);
                const status = getStopProgress(stop);
                const sColor = statusColor(status);
                const sLabel = statusLabel(status, kind, tpl);
                const isLast = i === doneItems.length - 1;
                const legLabel = getRouteLegLabel(route);

                const name =
                  tpl === 'worker_shuttle'
                    ? getStopPassenger(stop).name
                    : [stop.job?.first_name, stop.job?.last_name].filter(Boolean).join(' ') ||
                      stop.job?.business_name ||
                      `Stop #${stop.sequence_order ?? i + 1}`;

                const address = stop.address_formatted || stop.job?.address_formatted || '';
                const completedTime = stop.actual_departure_time || stop.job?.completed_at;
                const timeStr = completedTime
                  ? formatTime(completedTime)
                  : stop.actual_arrival_time
                    ? formatTime(stop.actual_arrival_time)
                    : '';

                return (
                  <TouchableOpacity
                    key={`${route.route_id}-${stop.id}`}
                    activeOpacity={0.7}
                    onPress={() => {
                      selectRoute(route.route_id);
                      router.push({
                        pathname: '/(home)/stop-detail',
                        params: { stopId: String(stop.id), routeId: String(route.route_id) },
                      });
                    }}
                    style={{ flexDirection: 'row', alignItems: 'stretch', paddingLeft: 16 }}
                  >
                    <View style={{ width: 8, marginRight: 12, justifyContent: 'center' }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: sColor }} />
                    </View>
                    <View
                      style={{
                        flex: 1,
                        minWidth: 0,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        paddingVertical: 12,
                        paddingRight: 14,
                        borderBottomWidth: isLast ? 0 : 0.5,
                        borderBottomColor: C.sep,
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                          <Text style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.41, fontWeight: '600', color: C.text, flex: 1 }} numberOfLines={1}>
                            {name}
                          </Text>
                          {!!timeStr && (
                            <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, fontVariant: ['tabular-nums'] }}>{timeStr}</Text>
                          )}
                        </View>
                        <Text style={{ fontSize: 15, lineHeight: 20, color: C.label }} numberOfLines={1}>
                          <Text style={{ color: sColor }}>{sLabel}</Text>
                          {legLabel ? ` · ${legLabel === 'GO' ? 'To work' : legLabel === 'RETURN' ? 'Return home' : legLabel}` : ''}
                          {address ? ` · ${address}` : ''}
                        </Text>
                      </View>
                      <ChevronRight />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
