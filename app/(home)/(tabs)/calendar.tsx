import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Svg, { Path, Rect } from 'react-native-svg';
import { useAuthStore } from '@/store/auth.store';
import { useRouteStore } from '@/store/route.store';
import { formatDistance } from '@/utils/distance.utils';
import {
  getRouteLegLabel,
  groupRouteStops,
  isStopFinished,
} from '@/utils/shuttleRoute.utils';

// ─── Design Tokens ────────────────────────────────────────────────────────────
const G = '#5EC299';
const CARD = '#131A16';
const LABEL = '#9AA6A0';
const SEP = 'rgba(255,255,255,0.08)';
const BLUE = '#7DB5FF';
const AMBER = '#F2B84B';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function getWeekDates(anchor: Date): Date[] {
  const d = new Date(anchor);
  const day = d.getDay();
  d.setDate(d.getDate() - day);
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(d);
    x.setDate(d.getDate() + i);
    return x;
  });
}

function getMonthGrid(year: number, month: number): (Date | null)[] {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const grid: (Date | null)[] = [];
  for (let i = 0; i < firstDay; i++) {
    grid.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    grid.push(new Date(year, month, d));
  }
  return grid;
}

function isoOf(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function sameDay(a: Date, b: Date) {
  return isoOf(a) === isoOf(b);
}

// ─── Icons ────────────────────────────────────────────────────────────────────
function ChevLeft() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path d="M10 12L6 8l4-4" stroke="#F2F5F3" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function ChevRight() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path d="M6 4l4 4-4 4" stroke="#F2F5F3" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function CalendarIcon() {
  return (
    <Svg width={15} height={15} viewBox="0 0 16 16" fill="none">
      <Rect x="2" y="3" width="12" height="11" rx="2" stroke={G} strokeWidth="1.4" />
      <Path d="M2 6.5h12" stroke={G} strokeWidth="1" />
      <Path d="M5 1.5v3M11 1.5v3" stroke={G} strokeWidth="1.4" strokeLinecap="round" />
    </Svg>
  );
}

function ChevronDownIcon() {
  return (
    <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
      <Path d="M2.5 4.5L6 8l3.5-3.5" stroke={LABEL} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function CloseIcon() {
  return (
    <Svg width={14} height={14} viewBox="0 0 14 14" fill="none">
      <Path d="M1 1l12 12M13 1L1 13" stroke={LABEL} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

// ─── Calendar Screen ──────────────────────────────────────────────────────────
export default function CalendarScreen() {
  const { assignedRoute, allRoutes, distanceUnit, fetchMyRoutes, selectRoute } = useRouteStore();
  const authTemplate = useAuthStore((s) => s.jobTemplate);
  const today = new Date();
  const [selected, setSelected] = useState(today);
  const [weekAnchor, setWeekAnchor] = useState(today);

  useEffect(() => {
    fetchMyRoutes();
  }, []);

  // Date Picker Modal state
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerYear, setPickerYear] = useState(today.getFullYear());
  const [pickerMonth, setPickerMonth] = useState(today.getMonth());

  const week = getWeekDates(weekAnchor);
  // A week can span two months. Name the one that holds most of the week (its middle day),
  // so the week of Nov 29 to Dec 5 reads "December", not "November".
  const monthLabel = `${MONTHS[week[3].getMonth()]} ${week[3].getFullYear()}`;

  const prevWeek = () => {
    const d = new Date(weekAnchor);
    d.setDate(d.getDate() - 7);
    setWeekAnchor(d);
    // Keep the day list on the week being looked at: same weekday, one week earlier.
    setSelected((day) => { const moved = new Date(day); moved.setDate(moved.getDate() - 7); return moved; });
  };

  const nextWeek = () => {
    const d = new Date(weekAnchor);
    d.setDate(d.getDate() + 7);
    setWeekAnchor(d);
    setSelected((day) => { const moved = new Date(day); moved.setDate(moved.getDate() + 7); return moved; });
  };

  const openPicker = () => {
    setPickerYear(selected.getFullYear());
    setPickerMonth(selected.getMonth());
    setPickerVisible(true);
  };

  const handleSelectDate = (d: Date) => {
    setSelected(d);
    setWeekAnchor(d);
    setPickerVisible(false);
  };

  const handleJumpToToday = () => {
    const now = new Date();
    setSelected(now);
    setWeekAnchor(now);
    setPickerVisible(false);
  };

  // Map routes to dates for the calendar dot
  const routeDate = assignedRoute?.scheduled_date
    ? assignedRoute.scheduled_date.slice(0, 10)
    : isoOf(today);

  const hasRouteOnDay = (d: Date) => {
    const targetIso = isoOf(d);
    if (allRoutes && allRoutes.length > 0) {
      const foundInAll = allRoutes.some(
        (r) => r.scheduled_date && r.scheduled_date.slice(0, 10) === targetIso
      );
      if (foundInAll) return true;
    }
    return targetIso === routeDate && !!assignedRoute;
  };

  const monthHasRoute = (mIdx: number) => {
    if (allRoutes && allRoutes.length > 0) {
      return allRoutes.some((r) => {
        if (!r.scheduled_date) return false;
        const dt = new Date(r.scheduled_date);
        return dt.getFullYear() === pickerYear && dt.getMonth() === mIdx;
      });
    }
    if (assignedRoute?.scheduled_date) {
      const dt = new Date(assignedRoute.scheduled_date);
      return dt.getFullYear() === pickerYear && dt.getMonth() === mIdx;
    }
    return false;
  };

  // Source route list (allRoutes, falling back to assignedRoute)
  const routePool = allRoutes.length > 0 ? allRoutes : assignedRoute ? [assignedRoute] : [];
  const weekIsoSet = new Set(week.map(isoOf));
  const weekRoutes = routePool.filter((r) => {
    const rIso = r.scheduled_date ? r.scheduled_date.slice(0, 10) : routeDate;
    return weekIsoSet.has(rIso);
  });

  // Stats for the week
  const totalStops = weekRoutes.reduce((sum, r) => {
    const visits = groupRouteStops(r, r.job_template_type ?? authTemplate).filter(
      (g) => g.kind !== 'start' && g.kind !== 'end',
    );
    return sum + visits.length;
  }, 0);
  const distanceM = weekRoutes.reduce((sum, r) => sum + (r.total_distance_meters ?? 0), 0);
  const distanceMi = formatDistance(distanceM, distanceUnit);

  // Routes for the selected day (ordered chronologically, GO before RETURN)
  const selectedIso = isoOf(selected);
  const selectedRoutes = routePool
    .filter((r) => (r.scheduled_date ? r.scheduled_date.slice(0, 10) : routeDate) === selectedIso)
    .sort((a, b) => {
      const ta = a.stops?.find((s) => s.planned_arrival_time)?.planned_arrival_time ?? '';
      const tb = b.stops?.find((s) => s.planned_arrival_time)?.planned_arrival_time ?? '';
      if (ta !== tb) return ta.localeCompare(tb);
      if (a.leg === 'GO' && b.leg === 'RETURN') return -1;
      if (a.leg === 'RETURN' && b.leg === 'GO') return 1;
      return a.route_id - b.route_id;
    });

  return (
    <View style={{ flex: 1, backgroundColor: '#04120B' }}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* ── Header ── */}
        <View style={{ paddingHorizontal: 20, paddingTop: 4, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 16 }}>
          <View>
            <Text style={{ fontSize: 15, color: LABEL, marginBottom: 2 }}>Schedule</Text>
            <Text style={{ fontSize: 34, fontWeight: '700', color: '#F2F5F3', letterSpacing: -1, lineHeight: 40 }}>
              Calendar
            </Text>
          </View>
          {!sameDay(selected, today) && (
            <TouchableOpacity
              onPress={handleJumpToToday}
              activeOpacity={0.75}
              style={{
                backgroundColor: 'rgba(94,194,153,0.15)',
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: 'rgba(94,194,153,0.3)',
              }}
            >
              <Text style={{ fontSize: 14, fontWeight: '600', color: G }}>Jump to Today</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── Week Navigator ── */}
        <View style={{ paddingHorizontal: 20, paddingBottom: 4 }}>
          {/* Month + nav arrows + interactive picker button */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <TouchableOpacity
              onPress={prevWeek}
              activeOpacity={0.7}
              style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#131A16', alignItems: 'center', justifyContent: 'center' }}
            >
              <ChevLeft />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={openPicker}
              activeOpacity={0.75}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: '#131A16',
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.08)',
              }}
            >
              <CalendarIcon />
              <Text style={{ fontSize: 15, fontWeight: '600', color: '#F2F5F3', letterSpacing: -0.3 }}>{monthLabel}</Text>
              <ChevronDownIcon />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={nextWeek}
              activeOpacity={0.7}
              style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#131A16', alignItems: 'center', justifyContent: 'center' }}
            >
              <ChevRight />
            </TouchableOpacity>
          </View>

          {/* Day strip */}
          <View style={{ flexDirection: 'row', gap: 4, marginBottom: 16 }}>
            {week.map((d, i) => {
              const isSelected = sameDay(d, selected);
              const isToday = sameDay(d, today);
              const hasDot = hasRouteOnDay(d);

              return (
                <TouchableOpacity
                  key={i}
                  onPress={() => setSelected(d)}
                  activeOpacity={0.7}
                  style={{
                    flex: 1,
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 5,
                    paddingVertical: 9,
                    paddingHorizontal: 4,
                    borderRadius: 14,
                    backgroundColor: isSelected ? G : isToday ? 'rgba(94,194,153,0.08)' : 'transparent',
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '500', color: isSelected ? 'rgba(0,0,0,0.6)' : LABEL }}>
                    {DAYS[d.getDay()]}
                  </Text>
                  <Text style={{ fontSize: 17, fontWeight: '700', color: isSelected ? '#04120B' : isToday ? G : '#F2F5F3', letterSpacing: -0.3 }}>
                    {d.getDate()}
                  </Text>
                  {/* Route dot */}
                  <View style={{ height: 5, alignItems: 'center', justifyContent: 'center' }}>
                    {hasDot && (
                      <View
                        style={{
                          width: 4,
                          height: 4,
                          borderRadius: 2,
                          backgroundColor: isSelected ? 'rgba(0,0,0,0.4)' : G,
                        }}
                      />
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Week summary strip */}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
            {[
              { label: 'Routes this week', value: `${weekRoutes.length}` },
              { label: 'Total stops', value: `${totalStops}` },
              { label: 'Total distance', value: distanceMi },
            ].map((s) => (
              <View key={s.label} style={{ flex: 1, backgroundColor: CARD, borderRadius: 12, padding: 10 }}>
                <Text style={{ fontSize: 12, color: LABEL, marginBottom: 3, lineHeight: 14 }}>{s.label}</Text>
                <Text style={{ fontSize: 16, fontWeight: '700', color: '#F2F5F3', fontVariant: ['tabular-nums'], letterSpacing: -0.3 }}>
                  {s.value}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* ── Day separator ── */}
        <View style={{ paddingHorizontal: 20, marginBottom: 12 }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: sameDay(selected, today) ? G : '#F2F5F3' }}>
            {sameDay(selected, today)
              ? 'Today'
              : selected.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
            {'  '}
            <Text style={{ fontSize: 15, fontWeight: '400', color: LABEL }}>
              · {selectedRoutes.length} route{selectedRoutes.length !== 1 ? 's' : ''}
            </Text>
          </Text>
        </View>

        {/* ── Routes for selected day ── */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
        >
          {selectedRoutes.length === 0 ? (
            <View style={{ backgroundColor: CARD, borderRadius: 16, padding: 32, alignItems: 'center' }}>
              <Text style={{ fontSize: 17, color: LABEL, marginBottom: 6 }}>No routes scheduled</Text>
              <Text style={{ fontSize: 14, color: '#2A3530' }}>Free day</Text>
            </View>
          ) : (
            <View style={{ backgroundColor: CARD, borderRadius: 16, overflow: 'hidden' }}>
              {selectedRoutes.map((route, i) => {
                const tpl = route.job_template_type ?? authTemplate ?? 'pickup_delivery_job';
                const isShuttle = tpl === 'worker_shuttle';
                const allStops = route.stops ?? [];
                const jobStops = allStops.filter((s) => !!s.job);
                const visitGroups = groupRouteStops(route, tpl).filter(
                  (g) => g.kind !== 'start' && g.kind !== 'end',
                );
                const totalJobs = jobStops.length > 0 ? jobStops.length : visitGroups.length;
                const completedJobs = (jobStops.length > 0 ? jobStops : allStops).filter(isStopFinished).length;
                const visitCount = visitGroups.length > 0 ? visitGroups.length : allStops.length;
                const pct = totalJobs > 0 ? (completedJobs / totalJobs) * 100 : 0;
                const routeName = route.name ?? `Route #${route.route_id}`;
                const legLabel = getRouteLegLabel(route);

                const uniquePassengers = new Set(
                  jobStops.map((s) => s.job?.id).filter((id): id is number => id != null),
                );
                const passengerTotal = uniquePassengers.size || jobStops.length;

                const durSec = route.total_duration_seconds ?? 0;
                const durH = Math.floor(durSec / 3600);
                const durMin = Math.floor((durSec % 3600) / 60);
                const routeDurationLabel = durSec > 0 ? `${durH}h ${durMin}m` : '';

                const isDone = route.assignment_status === 'completed';
                const isInProgress = route.assignment_status === 'in_progress';
                const statusText = isDone ? 'Done' : isInProgress ? 'In Progress' : 'Scheduled';
                const statusColor = isDone ? LABEL : isInProgress ? G : BLUE;
                const statusBg = isDone
                  ? 'rgba(255,255,255,0.06)'
                  : isInProgress
                    ? 'rgba(94,194,153,0.12)'
                    : 'rgba(125,181,255,0.12)';

                return (
                  <TouchableOpacity
                    key={route.route_id}
                    onPress={() => {
                      selectRoute(route.route_id);
                      router.push({
                        pathname: '/(home)/route-detail' as any,
                        params: { routeId: String(route.route_id) },
                      });
                    }}
                    activeOpacity={0.7}
                    style={{
                      padding: 14,
                      paddingHorizontal: 16,
                      borderBottomWidth: i < selectedRoutes.length - 1 ? 1 : 0,
                      borderBottomColor: SEP,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                      {/* Color stripe */}
                      <View
                        style={{
                          width: 3,
                          alignSelf: 'stretch',
                          borderRadius: 99,
                          backgroundColor: isDone ? '#2A3530' : legLabel === 'RETURN' ? BLUE : G,
                          flexShrink: 0,
                        }}
                      />
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                          <Text style={{ fontSize: 15, fontWeight: '600', color: '#F2F5F3', flex: 1, flexShrink: 1 }} numberOfLines={1}>
                            {routeName}
                          </Text>
                          {legLabel && (
                            <View
                              style={{
                                backgroundColor: legLabel === 'GO' ? 'rgba(94,194,153,0.14)' : 'rgba(125,181,255,0.16)',
                                paddingHorizontal: 7,
                                paddingVertical: 2,
                                borderRadius: 5,
                              }}
                            >
                              <Text style={{ fontSize: 12, fontWeight: '700', color: legLabel === 'GO' ? G : BLUE }}>
                                {legLabel}
                              </Text>
                            </View>
                          )}
                        </View>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
                          {routeDurationLabel ? (
                            <Text style={{ fontSize: 14, color: LABEL }}>⏱ {routeDurationLabel}</Text>
                          ) : null}
                          <Text style={{ fontSize: 14, color: LABEL }}>
                            {isShuttle
                              ? `${passengerTotal} passenger${passengerTotal !== 1 ? 's' : ''} (${visitCount} stops)`
                              : `${completedJobs}/${totalJobs} jobs (${visitCount} stops)`}
                          </Text>
                          {route.vehicle?.name ? (
                            <Text style={{ fontSize: 14, color: LABEL }} numberOfLines={1}>
                              🚐 {route.vehicle.name}
                            </Text>
                          ) : null}
                        </View>
                        {/* Progress bar */}
                        <View style={{ height: 2, backgroundColor: '#1B2420', borderRadius: 99 }}>
                          <View style={{ height: '100%', width: `${pct}%`, backgroundColor: isDone ? '#2A3530' : G, borderRadius: 99 }} />
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                          <Text style={{ fontSize: 13, fontWeight: '600', color: statusColor, backgroundColor: statusBg, paddingHorizontal: 9, paddingVertical: 2, borderRadius: 20 }}>
                            {statusText}
                          </Text>
                          {route.is_team_leader && (
                            <Text style={{ fontSize: 13, fontWeight: '600', color: AMBER, backgroundColor: 'rgba(242,184,75,0.12)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20 }}>
                              Team Leader
                            </Text>
                          )}
                        </View>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </ScrollView>

        {/* ── Fast Date Picker Modal ── */}
        <Modal
          visible={pickerVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setPickerVisible(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => setPickerVisible(false)}
            style={{
              flex: 1,
              backgroundColor: 'rgba(0,0,0,0.75)',
              justifyContent: 'center',
              alignItems: 'center',
              padding: 20,
            }}
          >
            <TouchableOpacity
              activeOpacity={1}
              onPress={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: 360,
                backgroundColor: '#131A16',
                borderRadius: 24,
                padding: 20,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.1)',
                shadowColor: '#04120B',
                shadowOffset: { width: 0, height: 10 },
                shadowOpacity: 0.5,
                shadowRadius: 20,
                elevation: 10,
              }}
            >
              {/* Modal Header */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <Text style={{ fontSize: 18, fontWeight: '700', color: '#F2F5F3' }}>Select Date</Text>
                <TouchableOpacity
                  onPress={() => setPickerVisible(false)}
                  style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#1B2420', alignItems: 'center', justifyContent: 'center' }}
                >
                  <CloseIcon />
                </TouchableOpacity>
              </View>

              {/* Year Navigation */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#1B2420', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 16 }}>
                <TouchableOpacity
                  onPress={() => setPickerYear((y) => y - 1)}
                  style={{ padding: 6 }}
                >
                  <ChevLeft />
                </TouchableOpacity>
                <Text style={{ fontSize: 17, fontWeight: '700', color: G, letterSpacing: -0.3 }}>{pickerYear}</Text>
                <TouchableOpacity
                  onPress={() => setPickerYear((y) => y + 1)}
                  style={{ padding: 6 }}
                >
                  <ChevRight />
                </TouchableOpacity>
              </View>

              {/* Months Grid (12 Months) */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}>
                {MONTHS.map((m, idx) => {
                  const isCur = idx === pickerMonth;
                  const hasMonthRoute = monthHasRoute(idx);
                  return (
                    <TouchableOpacity
                      key={m}
                      onPress={() => setPickerMonth(idx)}
                      style={{
                        width: '23%',
                        paddingVertical: 6,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: isCur ? G : 'rgba(255,255,255,0.05)',
                        position: 'relative',
                      }}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '600', color: isCur ? '#04120B' : '#F2F5F3' }}>
                        {m.slice(0, 3)}
                      </Text>
                      {hasMonthRoute && (
                        <View
                          style={{
                            position: 'absolute',
                            top: 3,
                            right: 4,
                            width: 5,
                            height: 5,
                            borderRadius: 2.5,
                            backgroundColor: isCur ? '#04120B' : G,
                          }}
                        />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Days Header */}
              <View style={{ flexDirection: 'row', marginBottom: 8 }}>
                {DAYS.map((d, idx) => (
                  <Text key={idx} style={{ width: '14.28%', textAlign: 'center', fontSize: 13, fontWeight: '600', color: LABEL }}>
                    {d}
                  </Text>
                ))}
              </View>

              {/* Month Grid */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {getMonthGrid(pickerYear, pickerMonth).map((d, idx) => {
                  if (!d) {
                    return <View key={`empty-${idx}`} style={{ width: '14.28%', height: 44 }} />;
                  }
                  const isSel = sameDay(d, selected);
                  const isTod = sameDay(d, today);
                  const hasDot = hasRouteOnDay(d);
                  return (
                    <TouchableOpacity
                      key={d.toISOString()}
                      onPress={() => handleSelectDate(d)}
                      style={{
                        width: '14.28%',
                        height: 44,
                        alignItems: 'center',
                        justifyContent: 'flex-start',
                        paddingTop: 2,
                      }}
                    >
                      <View
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 15,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isSel ? G : 'transparent',
                          borderWidth: isTod && !isSel ? 1.5 : 0,
                          borderColor: G,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 15,
                            fontWeight: isSel || isTod ? '700' : '500',
                            color: isSel ? '#04120B' : isTod ? G : '#F2F5F3',
                          }}
                        >
                          {d.getDate()}
                        </Text>
                      </View>
                      {/* Green dot indicator for route */}
                      <View style={{ height: 4, alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>
                        {hasDot && (
                          <View
                            style={{
                              width: 4,
                              height: 4,
                              borderRadius: 2,
                              backgroundColor: isSel ? '#04120B' : G,
                            }}
                          />
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Route Indicator Legend */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 8 }}>
                <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: G }} />
                <Text style={{ fontSize: 13, color: LABEL }}>Date with scheduled route</Text>
              </View>

              {/* Quick Actions */}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: SEP }}>
                <TouchableOpacity
                  onPress={handleJumpToToday}
                  style={{ flex: 1, height: 40, borderRadius: 12, backgroundColor: 'rgba(94,194,153,0.12)', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '600', color: G }}>Jump to Today</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setPickerVisible(false)}
                  style={{ flex: 1, height: 40, borderRadius: 12, backgroundColor: '#1B2420', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#F2F5F3' }}>Close</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      </SafeAreaView>
    </View>
  );
}
