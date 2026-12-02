'use no memo';
// ^ Colors here come from the live palette (C), which the React Compiler cannot see.
//   Without this line the screen would keep its old colors after a light or dark change.
import { useScheme } from '@/hooks/useScheme';
import { C } from '@/constants/theme';
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { useAuthStore } from '@/store/auth.store';
import { useRouteStore } from '@/store/route.store';
import { useStartRoute } from '@/hooks/useStartRoute';
import { AssignedRoute } from '@/types/route.types';
import { formatDistance } from '@/utils/distance.utils';
import { formatTime } from '../_components/homeScreen.utils';
import {
  getRouteLegLabel,
  getStopProgress,
  groupRouteStops,
  isRouteMissed,
} from '@/utils/shuttleRoute.utils';

// ─── Design Tokens ───────────────────────────────────────────────────────────

type RouteTab = 'active' | 'upcoming' | 'done' | 'missed';

// ─── Status Pill ─────────────────────────────────────────────────────────────
function StatusPill({ status }: { status: string }) {
  const [color, label] =
    status === 'in_progress' ? [C.green, 'In progress']
    : status === 'missed' ? [C.red, 'Missed']
    : status === 'upcoming' || status === 'acknowledged' ? [C.muted, 'Scheduled']
    : status === 'completed' ? [C.label, 'Done']
    : [C.label, 'Ready'];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: color }} />
      <Text style={{ fontSize: 15, lineHeight: 20, color: C.label }}>{label}</Text>
    </View>
  );
}

// ─── Chevron Icon ─────────────────────────────────────────────────────────────
function ChevronRight() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path d="M6 4l4 4-4 4" stroke={C.muted} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// ─── Play Icon ────────────────────────────────────────────────────────────────
function PlayIcon({ color }: { color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 14 14" fill="none">
      <Path d="M3 2L11 7L3 12V2Z" fill={color} />
    </Svg>
  );
}

// ─── Calendar Icon ────────────────────────────────────────────────────────────
function CalIcon() {
  return (
    <Svg width={11} height={11} viewBox="0 0 11 11" fill="none">
      <Rect x="1" y="2" width="9" height="8" rx="1.5" stroke={C.label} strokeWidth="1.2" />
      <Path d="M1 4.5h9" stroke={C.label} strokeWidth="1" />
      <Path d="M3.5 1v2M7.5 1v2" stroke={C.label} strokeWidth="1.2" strokeLinecap="round" />
    </Svg>
  );
}

// ─── Clock Icon ───────────────────────────────────────────────────────────────
function ClockIcon() {
  return (
    <Svg width={11} height={11} viewBox="0 0 11 11" fill="none">
      <Circle cx="5.5" cy="5.5" r="4.2" stroke={C.label} strokeWidth="1.2" />
      <Path d="M5.5 3.5v2l1.5 1" stroke={C.label} strokeWidth="1.2" strokeLinecap="round" />
    </Svg>
  );
}

// ─── MapPin Icon ──────────────────────────────────────────────────────────────
function MapPinIcon() {
  return (
    <Svg width={11} height={11} viewBox="0 0 11 11" fill="none">
      <Path d="M5.5 1C3.6 1 2 2.6 2 4.5c0 2.7 3.5 6.5 3.5 6.5S9 7.2 9 4.5C9 2.6 7.4 1 5.5 1z" stroke={C.label} strokeWidth="1.2" fill="none" />
      <Circle cx="5.5" cy="4.5" r="1" stroke={C.label} strokeWidth="1" />
    </Svg>
  );
}

function localIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function firstStopTimestamp(route: AssignedRoute): string {
  const first = (route.stops ?? []).find((s) => !!s.planned_arrival_time || !!s.planned_departure_time);
  return first?.planned_arrival_time || first?.planned_departure_time || route.scheduled_date || '';
}

function formatVehicleChip(vehicle?: AssignedRoute['vehicle'] | null): string | null {
  if (!vehicle) return null;
  // The server joins with bullets; the app uses one separator everywhere.
  if (vehicle.vehicle_summary) return vehicle.vehicle_summary.replace(/\s*•\s*/g, ' · ');
  const parts = [vehicle.name];
  if (vehicle.license_plate) parts.push(vehicle.license_plate);
  if (vehicle.capacity) parts.push(`${vehicle.capacity} seats`);
  return parts.filter(Boolean).join(' · ') || null;
}

// ─── Single Route Card ────────────────────────────────────────────────────────
function RouteCard({
  route,
  tab,
  defaultTemplate,
  onPress,
  onStart,
  startingRouteId,
}: {
  route: AssignedRoute;
  tab: RouteTab;
  defaultTemplate?: AssignedRoute['job_template_type'] | null;
  onPress: () => void;
  onStart: () => void;
  startingRouteId: number | null;
}) {
  const tpl = route.job_template_type ?? defaultTemplate ?? 'pickup_delivery_job';
  const isShuttle = tpl === 'worker_shuttle';
  const allStops = route.stops ?? [];
  const jobStops = allStops.filter((s) => !!s.job);
  const groups = groupRouteStops(route, tpl);
  const visitGroups = groups.filter((g) => g.kind !== 'start' && g.kind !== 'end');

  const uniquePassengerIds = new Set(
    jobStops.map((s) => s.job?.id).filter((id): id is number => id != null),
  );
  const passengerCount = uniquePassengerIds.size || jobStops.length;

  const totalActions = jobStops.length > 0 ? jobStops.length : visitGroups.length;
  // The bar fills only for what was actually done: a no-show does not move it.
  const completedActions = (jobStops.length > 0 ? jobStops : allStops).filter((s) => getStopProgress(s) === 'completed').length;
  const totalStops = visitGroups.length > 0 ? visitGroups.length : allStops.length;
  const pct = totalActions > 0 ? (completedActions / totalActions) * 100 : 0;
  const isActive = tab === 'active';
  // A missed route shows like an upcoming one (no bar, no button), with the word Missed.
  const isUpcoming = tab === 'upcoming' || tab === 'missed';
  const isInProgress = route.assignment_status === 'in_progress';
  const isStarting = startingRouteId === route.route_id;

  const distanceUnit = useRouteStore((s) => s.distanceUnit);

  // Format distance
  const distanceM = route.total_distance_meters ?? 0;
  const distanceMi = formatDistance(distanceM, distanceUnit);

  // Format duration
  const durSec = route.total_duration_seconds ?? 0;
  const durH = Math.floor(durSec / 3600);
  const durMin = Math.floor((durSec % 3600) / 60);
  const durationLabel = durSec > 0 ? `${durH}h ${durMin}m` : '—';

  // Date label
  const dateLabel = route.scheduled_date
    ? new Date(route.scheduled_date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    : 'Today';

  const routeName = route.name ?? `Route #${route.route_id}`;
  const legLabel = getRouteLegLabel(route);
  const vehicleChip = formatVehicleChip(route.vehicle);

  // First and last planned times of the trip, and the next stop still to do.
  const plannedTimes = allStops.map((stop) => stop.planned_arrival_time).filter((t): t is string => !!t);
  const startLabel = plannedTimes.length ? formatTime(plannedTimes[0]) : 'Time not set';
  const endLabel = plannedTimes.length > 1 ? formatTime(plannedTimes[plannedTimes.length - 1]) : '';
  const nextVisit = visitGroups.find((g) => g.progress === 'pending' || g.progress === 'partial');
  const nextVisitLabel = nextVisit
    ? [
        nextVisit.stops[0]?.planned_arrival_time ? formatTime(nextVisit.stops[0].planned_arrival_time) : null,
        nextVisit.stops.length > 1
          ? `${nextVisit.stops.length} passengers`
          : [nextVisit.stops[0]?.job?.first_name, nextVisit.stops[0]?.job?.last_name].filter(Boolean).join(' ') || null,
        nextVisit.stops[0]?.address_formatted || nextVisit.stops[0]?.job?.address_formatted,
      ].filter(Boolean).join(' · ')
    : '';

  const pillStatus = isInProgress ? 'in_progress' : tab === 'missed' ? 'missed' : tab === 'done' ? 'completed' : route.assignment_status === 'acknowledged' && isUpcoming ? 'upcoming' : tab;

  return (
    <View style={{ backgroundColor: C.card, borderRadius: 16, marginBottom: 12, overflow: 'hidden' }}>
      <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={{ padding: 20, paddingBottom: 16 }}>
        {/* When, first: the start time is the first thing a driver needs. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
            {legLabel && (
              <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.4, color: C.label }}>
                {legLabel === 'GO' ? 'TO WORK' : legLabel === 'RETURN' ? 'RETURN HOME' : legLabel}
              </Text>
            )}
            {route.is_team_leader && (
              <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.4, color: C.label }}>TEAM LEADER</Text>
            )}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <StatusPill status={pillStatus} />
            <ChevronRight />
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flexShrink: 1 }}>
            <Text style={{ fontSize: 13, lineHeight: 18, color: C.label, marginBottom: 0 }}>
              {isInProgress ? 'Planned start' : 'Starts'}
            </Text>
            <Text style={{ fontSize: 40, lineHeight: 46, fontWeight: '700', color: C.text, letterSpacing: 0.2, fontVariant: ['tabular-nums'] }}>
              {startLabel}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
            <Text style={{ fontSize: 17, lineHeight: 22, fontWeight: '600', color: C.text, letterSpacing: -0.41 }}>{dateLabel}</Text>
            <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, fontVariant: ['tabular-nums'] }}>
              {endLabel ? `until ${endLabel}` : durationLabel !== '—' ? durationLabel : ''}
            </Text>
          </View>
        </View>

        <Text style={{ fontSize: 17, lineHeight: 22, color: C.text, marginTop: 16, letterSpacing: -0.41 }} numberOfLines={1}>
          {[
            isShuttle ? `${passengerCount} ${passengerCount === 1 ? 'passenger' : 'passengers'}` : `${totalActions} ${totalActions === 1 ? 'job' : 'jobs'}`,
            `${totalStops} ${totalStops === 1 ? 'stop' : 'stops'}`,
            distanceMi !== '—' ? distanceMi : null,
          ].filter(Boolean).join(' · ')}
        </Text>
        <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, marginTop: 2, marginBottom: !isUpcoming ? 16 : 0 }} numberOfLines={1}>
          {[vehicleChip, routeName].filter(Boolean).join(' · ')}
        </Text>

        {/* !! matters: an empty label is the text '', and bare text inside a View is an error on a phone. */}
        {isInProgress && !!nextVisitLabel && (
          <View style={{ borderTopWidth: 0.5, borderTopColor: C.sep, paddingTop: 12, marginBottom: 14 }}>
            <Text style={{ fontSize: 13, lineHeight: 18, color: C.label }}>Next stop</Text>
            <Text style={{ fontSize: 17, lineHeight: 22, color: C.text, letterSpacing: -0.41 }} numberOfLines={1}>{nextVisitLabel}</Text>
          </View>
        )}

        {/* Progress bar — active + done only */}
        {!isUpcoming && (
          <View style={{ height: 4, backgroundColor: C.fill, borderRadius: 2, overflow: 'hidden' }}>
            <View
              style={{
                height: '100%',
                width: `${pct}%`,
                backgroundColor: tab === 'done' ? C.surface2 : C.green,
                borderRadius: 99,
              }}
            />
          </View>
        )}
      </TouchableOpacity>

      {/* Start / Continue CTA — active routes */}
      {isActive && (
        <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
          <TouchableOpacity
            onPress={onStart}
            disabled={startingRouteId !== null}
            activeOpacity={0.85}
            style={{
              height: 50,
              borderRadius: 14,
              backgroundColor: C.text,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              opacity: isStarting ? 0.6 : 1,
            }}
          >
            {isStarting && <ActivityIndicator size="small" color={C.onPrimary} />}
            <Text
              style={{
                fontSize: 17,
                lineHeight: 22,
                fontWeight: '600',
                letterSpacing: -0.41,
                color: C.onPrimary,
              }}
            >
              {isStarting ? 'Starting…' : isInProgress ? 'Continue route' : 'Start route'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Upcoming: address strip */}
      {isUpcoming && groups.length > 0 && (
        <View
          style={{
            borderTopWidth: 0.5,
            borderTopColor: C.sep,
            paddingHorizontal: 16,
            paddingVertical: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <MapPinIcon />
          <Text style={{ fontSize: 14, color: C.label, flex: 1 }} numberOfLines={1}>
            {(visitGroups[0] ?? groups[0])?.representative?.address_formatted ?? 'Route details pending'}
          </Text>
        </View>
      )}
    </View>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────
function EmptyTab({ tab }: { tab: Exclude<RouteTab, 'missed'> }) {
  const msgs: Record<Exclude<RouteTab, 'missed'>, { title: string; sub: string }> = {
    active: { title: 'No active routes', sub: 'Check Upcoming for scheduled routes.' },
    upcoming: { title: 'No upcoming routes', sub: "Your dispatcher hasn't shared any yet." },
    done: { title: 'No past routes', sub: 'Finished and missed routes will appear here.' },
  };
  const { title, sub } = msgs[tab];
  return (
    <View style={{ alignItems: 'center', paddingTop: 60 }}>
      <Text style={{ fontSize: 17, color: C.label, marginBottom: 6 }}>{title}</Text>
      <Text style={{ fontSize: 15, color: C.label, textAlign: 'center' }}>{sub}</Text>
    </View>
  );
}

// ─── Main Routes Screen ───────────────────────────────────────────────────────
export default function RoutesScreen() {
  useScheme();
  const { assignedRoute, allRoutes, distanceUnit, isLoading, fetchMyRoutes, selectRoute } = useRouteStore();
  const authTemplate = useAuthStore((s) => s.jobTemplate);
  const [tab, setTab] = useState<Exclude<RouteTab, 'missed'>>('active');
  const { requestStart, startingRouteId } = useStartRoute();

  useEffect(() => {
    fetchMyRoutes();
  }, [fetchMyRoutes]);

  // Current date label
  const today = new Date();
  const todayIso = localIsoDate(today);
  const dateLabel = today.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  const sortChronological = (routes: AssignedRoute[]) =>
    [...routes].sort((a, b) => {
      const ta = firstStopTimestamp(a);
      const tb = firstStopTimestamp(b);
      if (ta !== tb) return ta.localeCompare(tb);
      if (a.leg === 'GO' && b.leg === 'RETURN') return -1;
      if (a.leg === 'RETURN' && b.leg === 'GO') return 1;
      return a.route_id - b.route_id;
    });

  // Split routes from allRoutes into active, upcoming, and done tabs
  // A route whose day passed without being started is missed: it is listed with past routes and cannot be started.
  const missedRoutes = allRoutes.filter((r) => isRouteMissed(r, today));
  const missedIds = new Set(missedRoutes.map((r) => r.route_id));
  const nonCompleted = allRoutes.filter((r) => r.assignment_status !== 'completed' && !missedIds.has(r.route_id));
  const todayOpen = sortChronological(
    nonCompleted.filter(
      (r) =>
        r.assignment_status === 'in_progress' ||
        (r.scheduled_date && r.scheduled_date.slice(0, 10) === todayIso),
    ),
  );

  const currentActive =
    nonCompleted.find((r) => r.assignment_status === 'in_progress') ??
    nonCompleted.find((r) => r.assignment_status === 'acknowledged') ??
    nonCompleted.find((r) => r.assignment_status === 'pending') ??
    null;

  // Show all of today's open legs (e.g. GO + RETURN) under Active; fall back to currentActive if none are dated today
  const activeRoutes = todayOpen.length > 0 ? todayOpen : currentActive ? [currentActive] : [];
  const activeIdSet = new Set(activeRoutes.map((r) => r.route_id));
  const upcomingRoutes = sortChronological(nonCompleted.filter((r) => !activeIdSet.has(r.route_id)));
  const doneRoutes = allRoutes.filter((r) => r.assignment_status === 'completed');

  // Daily summary pills aggregate across all of today's routes (including completed morning legs)
  const todayAllRoutes = allRoutes.filter(
    (r) => r.scheduled_date && r.scheduled_date.slice(0, 10) === todayIso,
  );
  const summaryRoutes =
    todayAllRoutes.length > 0 ? todayAllRoutes : assignedRoute ? [assignedRoute] : [];

  const summaryJobStops = summaryRoutes.flatMap((r) => (r.stops ?? []).filter((s) => !!s.job));
  const summaryVisits = summaryRoutes.flatMap((r) =>
    groupRouteStops(r, r.job_template_type ?? authTemplate).filter(
      (g) => g.kind !== 'start' && g.kind !== 'end',
    ),
  );
  // A shuttle passenger is two stops (pickup and drop-off) of one job. Count people, not stops:
  // someone is done when every one of their stops is.
  const stopsByJob = new Map<number, typeof summaryJobStops>();
  for (const stop of summaryJobStops) {
    const id = stop.job!.id;
    stopsByJob.set(id, [...(stopsByJob.get(id) ?? []), stop]);
  }
  const countPeople = authTemplate === 'worker_shuttle';
  const totalJobCount = countPeople ? stopsByJob.size : summaryJobStops.length;
  const completedJobCount = countPeople
    ? [...stopsByJob.values()].filter((stops) => stops.every((s) => getStopProgress(s) === 'completed')).length
    : summaryJobStops.filter((s) => getStopProgress(s) === 'completed').length;

  const totalStops = summaryVisits.length;
  const completedCount = summaryVisits.filter(
    (g) => g.progress === 'completed' || g.progress === 'skipped',
  ).length;

  const distanceM = summaryRoutes.reduce((acc, r) => acc + (r.total_distance_meters ?? 0), 0);
  const distanceMi = formatDistance(distanceM, distanceUnit);

  const tabRoutes: Record<Exclude<RouteTab, 'missed'>, AssignedRoute[]> = {
    active: activeRoutes,
    upcoming: upcomingRoutes,
    done: [...missedRoutes, ...doneRoutes],
  };
  const displayed = tabRoutes[tab];

  const openRouteDetail = (route: AssignedRoute) => {
    selectRoute(route.route_id);
    router.push({
      pathname: '/(home)/route-detail' as any,
      params: { routeId: String(route.route_id) },
    });
  };

  const TAB_CFG: { key: Exclude<RouteTab, 'missed'>; label: string }[] = [
    { key: 'active', label: 'Active' },
    { key: 'upcoming', label: 'Upcoming' },
    { key: 'done', label: 'Past' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={C.statusBar} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* ── Header ── */}
        <View style={{ paddingHorizontal: 20, paddingTop: 4 }}>
          <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', color: C.label, letterSpacing: 0.4, textTransform: 'uppercase' }}>
            {dateLabel}
          </Text>
          <Text accessibilityRole="header" style={{ fontSize: 34, lineHeight: 41, fontWeight: '700', color: C.text, letterSpacing: 0.37, marginBottom: 6 }}>
            Routes
          </Text>
          {/* One line of progress instead of three tiles: the card below is the content. */}
          <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, marginBottom: 16, fontVariant: ['tabular-nums'] }}>
            {totalJobCount > 0
              ? [
                  `${completedJobCount} of ${totalJobCount} ${authTemplate === 'worker_shuttle' ? 'passengers' : 'jobs'} done`,
                  totalStops > 0 ? `${completedCount} of ${totalStops} stops` : null,
                  distanceMi !== '—' ? distanceMi : null,
                ].filter(Boolean).join('  ·  ')
              : 'Nothing assigned for today yet'}
          </Text>

          {/* ── Segmented control ── */}
          <View
            accessibilityRole="tablist"
            style={{ flexDirection: 'row', backgroundColor: C.fill, borderRadius: 9, padding: 2, marginBottom: 16 }}
          >
            {TAB_CFG.map(({ key, label }) => (
              <TouchableOpacity
                key={key}
                onPress={() => setTab(key)}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === key }}
                style={{
                  flex: 1,
                  height: 32,
                  justifyContent: 'center',
                  borderRadius: 7,
                  backgroundColor: tab === key ? C.segment : 'transparent',
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: tab === key ? '600' : '400', color: C.text, letterSpacing: -0.08 }}>
                  {label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* ── Content ── */}
        {isLoading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={C.green} size="large" />
            <Text style={{ color: C.label, fontSize: 15, marginTop: 12 }}>Loading routes...</Text>
          </View>
        ) : (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={isLoading} onRefresh={fetchMyRoutes} tintColor={C.green} colors={[C.green]} />
            }
          >
            {displayed.length === 0 ? (
              <EmptyTab tab={tab} />
            ) : (
              displayed.map((route) => (
                <RouteCard
                  key={route.route_id}
                  route={route}
                  tab={missedIds.has(route.route_id) ? 'missed' : tab}
                  defaultTemplate={authTemplate}
                  onPress={() => openRouteDetail(route)}
                  onStart={() => {
                    if (route.assignment_status === 'in_progress') {
                      openRouteDetail(route);
                    } else {
                      requestStart(route, () => openRouteDetail(route));
                    }
                  }}
                  startingRouteId={startingRouteId}
                />
              ))
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </View>
  );
}
