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
  isRouteMissed,
  isStopFinished,
} from '@/utils/shuttleRoute.utils';

// ─── Design Tokens ────────────────────────────────────────────────────────────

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
      <Path d="M10 12L6 8l4-4" stroke={C.text} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function ChevRight() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path d="M6 4l4 4-4 4" stroke={C.text} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function CalendarIcon() {
  return (
    <Svg width={15} height={15} viewBox="0 0 16 16" fill="none">
      <Rect x="2" y="3" width="12" height="11" rx="2" stroke={C.green} strokeWidth="1.4" />
      <Path d="M2 6.5h12" stroke={C.green} strokeWidth="1" />
      <Path d="M5 1.5v3M11 1.5v3" stroke={C.green} strokeWidth="1.4" strokeLinecap="round" />
    </Svg>
  );
}

function ChevronDownIcon() {
  return (
    <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
      <Path d="M2.5 4.5L6 8l3.5-3.5" stroke={C.label} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function CloseIcon() {
  return (
    <Svg width={14} height={14} viewBox="0 0 14 14" fill="none">
      <Path d="M1 1l12 12M13 1L1 13" stroke={C.label} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

// ─── Calendar Screen ──────────────────────────────────────────────────────────
export default function CalendarScreen() {
  useScheme();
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
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={C.statusBar} backgroundColor="transparent" translucent />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* ── Header ── */}
        <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
          <Text style={{ fontSize: 34, fontWeight: '700', color: C.text, letterSpacing: 0.37, lineHeight: 41 }}>
            Calendar
          </Text>
        </View>

        {/* ── Month, today, and week arrows on one quiet line ── */}
        <View style={{ paddingHorizontal: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44, marginTop: 4 }}>
            <TouchableOpacity
              onPress={openPicker}
              activeOpacity={0.6}
              accessibilityRole="button"
              accessibilityLabel={`${monthLabel}. Choose a date`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 44 }}
            >
              <Text style={{ fontSize: 20, lineHeight: 25, fontWeight: '600', color: C.text, letterSpacing: 0.38 }}>{monthLabel}</Text>
              <ChevronDownIcon />
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {!sameDay(selected, today) && (
                <TouchableOpacity
                  onPress={handleJumpToToday}
                  activeOpacity={0.6}
                  accessibilityRole="button"
                  style={{ height: 44, paddingHorizontal: 10, justifyContent: 'center' }}
                >
                  <Text style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.41, color: C.text }}>Today</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={prevWeek} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel="Previous week"
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <ChevLeft />
              </TouchableOpacity>
              <TouchableOpacity onPress={nextWeek} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel="Next week"
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -12 }}>
                <ChevRight />
              </TouchableOpacity>
            </View>
          </View>

          {/* Day strip: the chosen day is a white disc, today is green */}
          <View style={{ flexDirection: 'row', marginTop: 6, paddingBottom: 12, borderBottomWidth: 0.5, borderBottomColor: C.sep }}>
            {week.map((d, i) => {
              const isSelected = sameDay(d, selected);
              const isToday = sameDay(d, today);
              const hasDot = hasRouteOnDay(d);

              return (
                <TouchableOpacity
                  key={i}
                  onPress={() => setSelected(d)}
                  activeOpacity={0.6}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  style={{ flex: 1, alignItems: 'center', gap: 6 }}
                >
                  <Text style={{ fontSize: 13, lineHeight: 18, color: C.label }}>
                    {DAYS[d.getDay()]}
                  </Text>
                  <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: isSelected ? C.text : 'transparent' }}>
                    <Text style={{ fontSize: 20, lineHeight: 25, fontWeight: isSelected || isToday ? '600' : '400', color: isSelected ? C.onPrimary : isToday ? C.green : C.text, fontVariant: ['tabular-nums'] }}>
                      {d.getDate()}
                    </Text>
                  </View>
                  <View style={{ height: 5, alignItems: 'center', justifyContent: 'center' }}>
                    {hasDot && <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: C.label }} />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* ── Day heading ── */}
        <View style={{ paddingHorizontal: 20, marginTop: 20, marginBottom: 12 }}>
          <Text style={{ fontSize: 22, lineHeight: 28, fontWeight: '700', color: C.text, letterSpacing: 0.35 }}>
            {sameDay(selected, today)
              ? 'Today'
              : selected.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </Text>
          <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, fontVariant: ['tabular-nums'] }}>
            {selectedRoutes.length === 0
              ? 'No routes'
              : `${selectedRoutes.length} ${selectedRoutes.length === 1 ? 'route' : 'routes'}`}
            {weekRoutes.length > 0 ? ` · ${weekRoutes.length} this week, ${totalStops} stops${distanceMi && distanceMi !== '—' ? `, ${distanceMi}` : ''}` : ''}
          </Text>
        </View>

        {/* ── Routes for selected day ── */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
        >
          {selectedRoutes.length === 0 ? (
            <View style={{ paddingTop: 48, alignItems: 'center' }}>
              <Text style={{ fontSize: 17, lineHeight: 22, color: C.label }}>Nothing scheduled for this day.</Text>
            </View>
          ) : (
            <View style={{ backgroundColor: C.card, borderRadius: 16, overflow: 'hidden' }}>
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
                const isMissed = isRouteMissed(route);
                const statusText = isDone ? 'Done' : isInProgress ? 'In progress' : isMissed ? 'Missed' : 'Scheduled';
                const statusColor = isDone ? C.muted : isInProgress ? C.green : isMissed ? C.red : C.label;
                const statusBg = isDone
                  ? C.fill
                  : isInProgress
                    ? C.greenTint
                    : C.blueTint;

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
                    activeOpacity={0.6}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16 }}
                  >
                    <View
                      style={{
                        flex: 1,
                        minWidth: 0,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        paddingVertical: 12,
                        paddingRight: 14,
                        borderBottomWidth: i < selectedRoutes.length - 1 ? 0.5 : 0,
                        borderBottomColor: C.sep,
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.41, fontWeight: '600', color: C.text }} numberOfLines={1}>
                          {routeName}
                        </Text>
                        <Text style={{ fontSize: 15, lineHeight: 20, color: C.label, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                          {[
                            legLabel === 'GO' ? 'To work' : legLabel === 'RETURN' ? 'Return home' : null,
                            isShuttle
                              ? `${passengerTotal} ${passengerTotal === 1 ? 'passenger' : 'passengers'}`
                              : `${completedJobs} of ${totalJobs} jobs`,
                            `${visitCount} stops`,
                            routeDurationLabel || null,
                          ].filter(Boolean).join(' · ')}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: statusColor }} />
                          <Text style={{ fontSize: 13, lineHeight: 18, color: C.label }} numberOfLines={1}>
                            {[statusText, route.vehicle?.name, route.is_team_leader ? 'Team leader' : null].filter(Boolean).join(' · ')}
                          </Text>
                        </View>
                      </View>
                      <View style={{ opacity: 0.4 }}><ChevRight /></View>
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
                backgroundColor: C.card,
                borderRadius: 14,
                padding: 20,
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: 10 },
                shadowOpacity: 0.5,
                shadowRadius: 20,
                elevation: 10,
              }}
            >
              {/* Modal Header */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <Text style={{ fontSize: 17, lineHeight: 22, fontWeight: '600', color: C.text }}>Choose a date</Text>
                <TouchableOpacity
                  onPress={() => setPickerVisible(false)}
                  style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' }}
                >
                  <CloseIcon />
                </TouchableOpacity>
              </View>

              {/* Year Navigation */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.surface, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 16 }}>
                <TouchableOpacity
                  onPress={() => setPickerYear((y) => y - 1)}
                  style={{ padding: 6 }}
                >
                  <ChevLeft />
                </TouchableOpacity>
                <Text style={{ fontSize: 17, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'] }}>{pickerYear}</Text>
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
                        paddingVertical: 9,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: isCur ? C.text : C.fill,
                        position: 'relative',
                      }}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '600', color: isCur ? C.onPrimary : C.text }}>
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
                            backgroundColor: isCur ? C.onPrimary : C.label,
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
                  <Text key={idx} style={{ width: '14.28%', textAlign: 'center', fontSize: 13, fontWeight: '600', color: C.label }}>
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
                          backgroundColor: isSel ? C.text : 'transparent',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 15,
                            fontWeight: isSel || isTod ? '600' : '400',
                            color: isSel ? C.onPrimary : isTod ? C.green : C.text,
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
                              backgroundColor: isSel ? C.onPrimary : C.label,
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
                <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: C.label }} />
                <Text style={{ fontSize: 13, color: C.label }}>A dot marks a day with a route</Text>
              </View>

              {/* Quick Actions */}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, paddingTop: 14, borderTopWidth: 0.5, borderTopColor: C.sep }}>
                <TouchableOpacity
                  onPress={handleJumpToToday}
                  style={{ flex: 1, height: 44, borderRadius: 12, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ fontSize: 17, color: C.text }}>Today</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setPickerVisible(false)}
                  style={{ flex: 1, height: 44, borderRadius: 12, backgroundColor: C.text, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ fontSize: 17, fontWeight: '600', color: C.onPrimary }}>Done</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      </SafeAreaView>
    </View>
  );
}
