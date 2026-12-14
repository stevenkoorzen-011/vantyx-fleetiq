import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { serviceData } from "@/server/data";
import {
  computeKpis,
  periodRange,
  shiftPeriod,
  shiftWindow,
  unionMinutes,
  recordInterval,
  DEFAULT_CONFIG,
} from "@/lib/fleet-engine";
import { resolveShift, fromZoned, zonedParts, DEFAULT_SHIFTS } from "@/lib/shift";

import {
  asArray,
  nowIso,
  minutesBetween,
  loadFleet,
  syncEquipmentStatus,
  audit,
  runSchedules,
} from "@/lib/fleet-ops";

/* ------------------------------------------------------------------ */
/* Reads                                                              */
/* ------------------------------------------------------------------ */

export const getSnapshot = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ siteCode: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const fleet = await loadFleet(svc, data.siteCode);
    const siteCode = fleet.site?.code;

    const [delaysRes, eventsRes, notesRes] = await Promise.all([
      svc.entities.DelayRecord.filter(
        { site_code: siteCode, status: { $ne: "closed" } },
        { sort: "-start_time", limit: 300 }
      ),
      svc.entities.ExternalInfluenceEvent.filter({ site_code: siteCode }, { sort: "-start_time", limit: 60 }),
      svc.entities.Notification.filter({ resolved: false }, { sort: "-created_date", limit: 20 }),
    ]);

    const openEvents = asArray(eventsRes).filter((e) => e.status === "open");
    const impacts = openEvents.length
      ? asArray(
          await svc.entities.ExternalImpact.filter(
            { event_id: { $in: openEvents.map((e) => e.id) } },
            { limit: 500 }
          )
        )
      : [];

    return {
      site: fleet.site,
      sites: fleet.sites,
      config: fleet.config,
      shifts: fleet.shifts,
      categories: fleet.categories,
      delayCategories: fleet.delayCategories,
      delayCodes: fleet.delayCodes,
      equipment: fleet.equipment,
      openDelays: asArray(delaysRes),
      externalEvents: asArray(eventsRes),
      openImpacts: impacts,
      notifications: asArray(notesRes),
      serverTime: nowIso(),
    };
  });

/**
 * Everything the control room video wall needs in one round trip: live machine
 * states, the selected shift's availability and the shift before it.
 */
export const getVideoWall = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ siteCode: z.string().optional(), shiftCode: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const fleet = await loadFleet(svc, data.siteCode);
    const siteCode = fleet.site?.code;
    const tz = fleet.config.timezone;
    const now = new Date();
    const shifts = fleet.shifts.length ? fleet.shifts : DEFAULT_SHIFTS;
    const shift = shifts.find((s) => s.code === data.shiftCode) || resolveShift(now, shifts, tz);

    const current = shiftPeriod(shift, now, tz, 0);
    const previous = shiftPeriod(shift, now, tz, -1);

    const windowRecords = (period) =>
      svc.entities.DelayRecord.filter(
        {
          $and: [
            { site_code: siteCode },
            { start_time: { $lte: period.to.toISOString() } },
            { $or: [{ end_time: { $gte: period.from.toISOString() } }, { status: { $ne: "closed" } }] },
          ],
        },
        { sort: "-start_time", limit: 2000 }
      );

    const [currentRes, previousRes, openRes] = await Promise.all([
      windowRecords(current),
      windowRecords(previous),
      svc.entities.DelayRecord.filter(
        { site_code: siteCode, status: { $ne: "closed" } },
        { sort: "start_time", limit: 400 }
      ),
    ]);

    const kpiFor = (records, period) =>
      computeKpis({
        records: asArray(records),
        equipment: fleet.equipment,
        period,
        config: fleet.config,
        shifts,
        delayCategories: fleet.delayCategories,
        now,
        timeZone: tz,
      });

    return {
      site: fleet.site,
      sites: fleet.sites,
      config: fleet.config,
      shifts,
      categories: fleet.categories,
      delayCategories: fleet.delayCategories,
      equipment: fleet.equipment,
      shift: { code: shift.code, name: shift.name, start_time: shift.start_time, end_time: shift.end_time },
      current: {
        from: current.from.toISOString(),
        to: current.to.toISOString(),
        end: current.end.toISOString(),
        kpis: kpiFor(currentRes, current),
      },
      previous: {
        from: previous.from.toISOString(),
        to: previous.to.toISOString(),
        kpis: kpiFor(previousRes, previous),
      },
      openDelays: asArray(openRes),
      serverTime: now.toISOString(),
    };
  });

/**
 * One machine's shift history: every booking that touches the window, the
 * configured shift it belongs to, and the shift's availability/utilisation.
 */
export const getMachineTimeline = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(
    z.object({
      equipmentId: z.string(),
      siteCode: z.string().optional(),
      shiftCode: z.string().optional(),
      date: z.string().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const fleet = await loadFleet(svc, data.siteCode);
    const tz = fleet.config.timezone;
    const now = new Date();
    const shifts = fleet.shifts.length ? fleet.shifts : DEFAULT_SHIFTS;
    const machine =
      fleet.equipment.find((m) => m.id === data.equipmentId) ||
      (await svc.entities.Equipment.get(data.equipmentId));

    const shift = shifts.find((s) => s.code === data.shiftCode) || resolveShift(now, shifts, tz);

    let start;
    let end;
    if (data.date) {
      const [y, m, d] = data.date.split("-").map(Number);
      const anchor = fromZoned({ year: y, month: m, day: d, hour: 12, minute: 0 }, tz);
      const win = shiftWindow(anchor, shift, tz);
      start = win.start;
      end = win.end;
    } else {
      const p = shiftPeriod(shift, now, tz, 0);
      start = p.from;
      end = p.end;
    }

    const started = now.getTime() >= start.getTime();
    const periodTo = started ? new Date(Math.min(now.getTime(), end.getTime())) : end;

    const [records, sessions] =
      periodTo.getTime() > start.getTime()
        ? await Promise.all([
            svc.entities.DelayRecord.filter(
              {
                $and: [
                  { equipment_id: machine.id },
                  { start_time: { $lte: periodTo.toISOString() } },
                  { $or: [{ end_time: { $gte: start.toISOString() } }, { status: { $ne: "closed" } }] },
                ],
              },
              { sort: "start_time", limit: 300 }
            ).then(asArray),
            svc.entities.ProductionSession.filter(
              {
                $and: [
                  { equipment_id: machine.id },
                  { start_time: { $lte: periodTo.toISOString() } },
                  { $or: [{ end_time: { $gte: start.toISOString() } }, { status: "running" }] },
                ],
              },
              { sort: "start_time", limit: 100 }
            ).then(asArray),
          ])
        : [[], []];

    const kpi = computeKpis({
      records,
      equipment: [machine],
      period: { from: start, to: periodTo, label: shift.name || "Shift" },
      config: fleet.config,
      shifts,
      delayCategories: fleet.delayCategories,
      now,
      timeZone: tz,
    });
    const row = kpi.machineRows[0] || null;

    const bucketOf = (rec) => {
      const code = String(rec.delay_category_code || "").toUpperCase();
      if (code === "STRATA" || code === "COMMS") return "comms";
      if (rec.main_category === "external_influence" || code === "PLANT") return "external";
      if (rec.main_category === "procedural") return "procedural";
      if (code === "ELEC") return "electrical";
      if (code === "MECH") return "mechanical";
      return "operational";
    };

    const groups = {
      mechanical: [],
      electrical: [],
      operational: [],
      external: [],
      comms: [],
      procedural: [],
    };
    const everyInterval = [];
    records.forEach((rec) => {
      const iv = recordInterval(rec, start.getTime(), periodTo.getTime(), now.getTime());
      if (!iv) return;
      everyInterval.push(iv);
      groups[bucketOf(rec)].push(iv);
    });

    const minutes = (list) => Math.round(unionMinutes(list));
    const periodMinutes = Math.max(0, Math.round((periodTo.getTime() - start.getTime()) / 60000));
    const downtimeMinutes = minutes(everyInterval);

    const p = zonedParts(start, tz);
    const pad = (n) => String(n).padStart(2, "0");

    return {
      machine: {
        id: machine.id,
        machine_no: machine.machine_no,
        category_code: machine.category_code,
        category_name: machine.category_name,
        live_status: machine.live_status,
        live_delay_reason: machine.live_delay_reason,
        live_delay_start: machine.live_delay_start,
      },
      shift: {
        code: shift.code,
        name: shift.name,
        start_time: shift.start_time,
        end_time: shift.end_time,
        crosses_midnight: !!shift.crosses_midnight,
      },
      shifts: shifts.map((s) => ({ code: s.code, name: s.name, start_time: s.start_time, end_time: s.end_time })),
      window: {
        from: start.toISOString(),
        to: periodTo.toISOString(),
        end: end.toISOString(),
        started,
        live: started && now.getTime() < end.getTime(),
      },
      cursor: { date: `${p.year}-${pad(p.month)}-${pad(p.day)}`, shiftCode: shift.code },
      timeZone: tz,
      records,
      sessions: sessions.map((s) => ({
        id: s.id,
        operator_name: s.operator_name || "",
        operator_number: s.operator_number || "",
        start_time: s.start_time,
        end_time: s.end_time || "",
        status: s.status,
        engine_hours_used: s.engine_hours_used ?? null,
      })),
      summary: {
        periodMinutes,
        downtimeMinutes,
        unconfirmedMinutes: Math.max(0, periodMinutes - downtimeMinutes),
        // Logged operator production time in this window, overlaps counted once.
        operatingMinutes: Math.round(
          unionMinutes(
            sessions
              .map((s) => recordInterval(s, start.getTime(), periodTo.getTime(), now.getTime()))
              .filter(Boolean)
          )
        ),
        buckets: {
          mechanical: minutes(groups.mechanical),
          electrical: minutes(groups.electrical),
          operational: minutes(groups.operational),
          external: minutes(groups.external),
          comms: minutes(groups.comms),
          procedural: minutes(groups.procedural),
        },
        availability: row ? row.availability : null,
        utilisation: row ? row.utilisation : null,
        breakdowns: row ? row.breakdowns : 0,
        excluded: !row,
      },
    };
  });

export const getAnalytics = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(
    z.object({
      siteCode: z.string().optional(),
      preset: z.string().optional(),
      from: z.string().optional(),
      to: z.string().optional(),
      equipmentId: z.string().optional(),
      equipmentCategory: z.string().optional(),
      shiftCode: z.string().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const fleet = await loadFleet(svc, data.siteCode);
    const siteCode = fleet.site?.code;
    const period = periodRange(
      { preset: data.preset, from: data.from, to: data.to },
      fleet.shifts,
      new Date(),
      fleet.config.timezone
    );

    const records = asArray(
      await svc.entities.DelayRecord.filter(
        {
          $and: [
            { site_code: siteCode },
            { start_time: { $lte: period.to.toISOString() } },
            { $or: [{ end_time: { $gte: period.from.toISOString() } }, { status: { $ne: "closed" } }] },
            ...(data.equipmentId ? [{ equipment_id: data.equipmentId }] : []),
            ...(data.shiftCode ? [{ shift_code: data.shiftCode }] : []),
          ],
        },
        { sort: "-start_time", limit: 2000 }
      )
    );

    const equipment = data.equipmentCategory
      ? fleet.equipment.filter((m) => m.category_code === data.equipmentCategory)
      : fleet.equipment;
    const scoped = data.equipmentCategory
      ? records.filter((r) => r.category_code === data.equipmentCategory)
      : records;

    const result = computeKpis({
      records: scoped,
      equipment,
      period,
      config: fleet.config,
      shifts: fleet.shifts,
      delayCategories: fleet.delayCategories,
    });

    return { ...result, site: fleet.site, config: fleet.config, recordCount: scoped.length };
  });

export const getPeriodRecords = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(
    z.object({
      siteCode: z.string().optional(),
      preset: z.string().optional(),
      from: z.string().optional(),
      to: z.string().optional(),
      limit: z.number().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const fleet = await loadFleet(svc, data.siteCode);
    const siteCode = fleet.site?.code;
    const period = periodRange(
      { preset: data.preset, from: data.from, to: data.to },
      fleet.shifts,
      new Date(),
      fleet.config.timezone
    );

    const [recordsRes, eventsRes] = await Promise.all([
      svc.entities.DelayRecord.filter(
        {
          $and: [
            { site_code: siteCode },
            { start_time: { $lte: period.to.toISOString() } },
            { $or: [{ end_time: { $gte: period.from.toISOString() } }, { status: { $ne: "closed" } }] },
          ],
        },
        { sort: "-start_time", limit: data.limit || 1000 }
      ),
      svc.entities.ExternalInfluenceEvent.filter(
        { site_code: siteCode, start_time: { $lte: period.to.toISOString() } },
        { sort: "-start_time", limit: 200 }
      ),
    ]);

    return {
      period: { from: period.from.toISOString(), to: period.to.toISOString(), label: period.label },
      records: asArray(recordsRes),
      events: asArray(eventsRes),
      site: fleet.site,
      config: fleet.config,
    };
  });

/* ------------------------------------------------------------------ */
/* Delay booking                                                      */
/* ------------------------------------------------------------------ */

export const bookDelay = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      equipmentId: z.string(),
      delayCodeId: z.string(),
      startTime: z.string(),
      comments: z.string().max(2000).optional(),
      siteCode: z.string().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const user = context.user;
    const fleet = await loadFleet(svc, data.siteCode);

    const [equipment, code] = await Promise.all([
      svc.entities.Equipment.get(data.equipmentId),
      svc.entities.DelayCode.get(data.delayCodeId),
    ]);

    const existing = asArray(
      await svc.entities.DelayRecord.filter(
        { equipment_id: data.equipmentId, status: { $ne: "closed" } },
        { limit: 50 }
      )
    );
    const clash = existing.find(
      (r) =>
        r.main_category === code.main_category ||
        (code.main_category === "availability_loss" && r.main_category === "availability_loss")
    );
    if (clash) {
      return {
        ok: false,
        message: `${equipment.machine_no} already has an active ${clash.delay_description} booking since ${new Date(
          clash.start_time
        ).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}. Close it before booking another.`,
      };
    }

    const shift = resolveShift(new Date(data.startTime), fleet.shifts, fleet.config.timezone);
    const record = await svc.entities.DelayRecord.create({
      equipment_id: equipment.id,
      machine_no: equipment.machine_no,
      site_code: equipment.site_code || fleet.site?.code,
      category_code: equipment.category_code,
      category_name: equipment.category_name,
      delay_category_code: code.delay_category_code || "",
      delay_category_name: code.delay_category_name || code.subcategory || "",
      delay_code_id: code.id,
      delay_code: code.code,
      delay_description: code.description,
      main_category: code.main_category,
      subcategory: code.subcategory || "",
      department: code.department || "",
      availability_impact: !!code.availability_impact,
      utilisation_impact: !!code.utilisation_impact,
      external_flag: !!code.external_flag,
      scheduled: !!code.scheduled,
      reporting_treatment: code.reporting_treatment,
      start_time: data.startTime,
      status: "open",
      shift_name: shift?.name || "",
      shift_code: shift?.code || "",
      comments: data.comments || "",
      source: "manual",
      booked_by_name: user?.full_name || user?.email || "",
      confirmed: true,
    });

    await syncEquipmentStatus(svc, equipment.id);

    await audit(svc, user, {
      action: "delay.booked",
      entity_type: "DelayRecord",
      entity_id: record.id,
      machine_no: equipment.machine_no,
      description: `${code.description} booked against ${equipment.machine_no}`,
    });

    if (code.main_category === "availability_loss") {
      await svc.entities.Notification.create({
        title: `Breakdown — ${equipment.machine_no}`,
        message: `${code.description} booked at ${new Date(data.startTime).toLocaleTimeString("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
        })}.`,
        severity: "critical",
        category: "breakdown",
        entity_type: "DelayRecord",
        entity_id: record.id,
        site_code: equipment.site_code || fleet.site?.code,
        machine_no: equipment.machine_no,
      });
    }

    return { ok: true, record, machineNo: equipment.machine_no, delayDescription: code.description };
  });

/** Books the same reason against several machines, creating one linked record per machine. */
export const bookDelayBulk = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      equipmentIds: z.array(z.string()).min(1).max(80),
      delayCodeId: z.string(),
      startTime: z.string(),
      comments: z.string().max(2000).optional(),
      siteCode: z.string().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const user = context.user;
    const fleet = await loadFleet(svc, data.siteCode);
    const code = await svc.entities.DelayCode.get(data.delayCodeId);
    const shift = resolveShift(new Date(data.startTime), fleet.shifts, fleet.config.timezone);
    const batchId = crypto.randomUUID();
    const bookedByName = user?.full_name || user?.email || "";

    const fetched = await Promise.all(data.equipmentIds.map((id) => svc.entities.Equipment.get(id)));
    const machines = fetched.filter(Boolean);

    const openRes = asArray(
      await svc.entities.DelayRecord.filter(
        { equipment_id: { $in: machines.map((m) => m.id) }, status: { $ne: "closed" } },
        { limit: 500 }
      )
    );
    const openByMachine = new Map();
    openRes.forEach((r) => {
      const list = openByMachine.get(r.equipment_id) || [];
      list.push(r);
      openByMachine.set(r.equipment_id, list);
    });

    const accepted = [];
    const skipped = [];
    machines.forEach((m) => {
      const clash = (openByMachine.get(m.id) || []).find((r) => r.main_category === code.main_category);
      if (clash) {
        skipped.push({
          machine_no: m.machine_no,
          message: `already has ${clash.delay_description} open since ${new Date(clash.start_time).toLocaleTimeString(
            "en-GB",
            { hour: "2-digit", minute: "2-digit" }
          )}`,
        });
      } else {
        accepted.push(m);
      }
    });

    if (!accepted.length) {
      return {
        ok: false,
        created: 0,
        skipped,
        message: "Every selected machine already has an open delay in this classification.",
      };
    }

    const payload = accepted.map((m) => ({
      equipment_id: m.id,
      machine_no: m.machine_no,
      site_code: m.site_code || fleet.site?.code,
      category_code: m.category_code,
      category_name: m.category_name,
      delay_category_code: code.delay_category_code || "",
      delay_category_name: code.delay_category_name || code.subcategory || "",
      delay_code_id: code.id,
      delay_code: code.code,
      delay_description: code.description,
      main_category: code.main_category,
      subcategory: code.subcategory || "",
      department: code.department || "",
      availability_impact: !!code.availability_impact,
      utilisation_impact: !!code.utilisation_impact,
      external_flag: !!code.external_flag,
      scheduled: !!code.scheduled,
      reporting_treatment: code.reporting_treatment,
      start_time: data.startTime,
      status: "open",
      shift_name: shift?.name || "",
      shift_code: shift?.code || "",
      comments: data.comments || "",
      source: "manual",
      batch_id: batchId,
      booked_by_name: bookedByName,
      confirmed: true,
    }));

    await svc.entities.DelayRecord.bulkCreate(payload);
    await Promise.all(accepted.map((m) => syncEquipmentStatus(svc, m.id)));

    await audit(svc, user, {
      action: "delay.bulk_booked",
      entity_type: "DelayRecord",
      description: `${code.description} booked against ${accepted.length} machines`,
      metadata: { batch_id: batchId, machines: accepted.map((m) => m.machine_no) },
    });

    if (code.main_category === "availability_loss") {
      await svc.entities.Notification.create({
        title: `Breakdown — ${accepted.length} machines`,
        message: `${code.description} booked against ${accepted.map((m) => m.machine_no).join(", ")}.`,
        severity: "critical",
        category: "breakdown",
        entity_type: "DelayRecord",
        entity_id: batchId,
        site_code: fleet.site?.code,
      });
    }

    return {
      ok: true,
      created: accepted.length,
      skipped,
      machineNo: accepted.map((m) => m.machine_no).join(", "),
      delayDescription: code.description,
      delayCategoryName: code.delay_category_name || "",
      batchId,
    };
  });

export const closeDelay = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      delayId: z.string(),
      endTime: z.string().optional(),
      comments: z.string().max(2000).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const user = context.user;
    const record = await svc.entities.DelayRecord.get(data.delayId);
    if (record.status === "closed") return { ok: false, message: "This delay is already closed." };

    const endTime = data.endTime || nowIso();
    if (Date.parse(endTime) <= Date.parse(record.start_time)) {
      return { ok: false, message: "The close time must be after the start time." };
    }

    const duration = minutesBetween(record.start_time, endTime);
    const comments = [record.comments, data.comments].filter(Boolean).join("\n");

    await svc.entities.DelayRecord.update(record.id, {
      status: "closed",
      end_time: endTime,
      duration_minutes: duration,
      closed_by_name: user?.full_name || user?.email || "",
      comments,
    });

    if (record.external_event_id) {
      const impacts = asArray(
        await svc.entities.ExternalImpact.filter({ delay_record_id: record.id }, { limit: 5 })
      );
      await Promise.all(
        impacts.map((i) =>
          svc.entities.ExternalImpact.update(i.id, {
            status: "closed",
            end_time: endTime,
            duration_minutes: minutesBetween(i.start_time, endTime),
          })
        )
      );
    }

    await syncEquipmentStatus(svc, record.equipment_id);
    await audit(svc, user, {
      action: "delay.closed",
      entity_type: "DelayRecord",
      entity_id: record.id,
      machine_no: record.machine_no,
      description: `${record.delay_description} closed after ${duration} minutes`,
    });

    return { ok: true, duration };
  });

export const correctDelay = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      delayId: z.string(),
      startTime: z.string().optional(),
      endTime: z.string().optional(),
      delayCodeId: z.string().optional(),
      reason: z.string().max(500).optional(),
      comments: z.string().max(2000).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const user = context.user;
    const record = await svc.entities.DelayRecord.get(data.delayId);

    const patch = { correction_count: (record.correction_count || 0) + 1 };
    if (data.startTime) patch.start_time = data.startTime;
    if (data.endTime) patch.end_time = data.endTime;
    if (data.comments !== undefined) patch.comments = data.comments;

    if (data.delayCodeId) {
      const code = await svc.entities.DelayCode.get(data.delayCodeId);
      if (code.id !== record.delay_code_id) {
        // Reclassification keeps the original booking time and the original reason on record.
        Object.assign(patch, {
          reclassified: true,
          reclassified_at: nowIso(),
          reclassified_by_name: user?.full_name || user?.email || "",
        });
        if (!record.original_delay_description) {
          Object.assign(patch, {
            original_delay_code: record.delay_code || "",
            original_delay_description: record.delay_description || "",
            original_delay_category_name: record.delay_category_name || record.subcategory || "",
          });
        }
      }
      Object.assign(patch, {
        delay_category_code: code.delay_category_code || "",
        delay_category_name: code.delay_category_name || code.subcategory || "",
        delay_code_id: code.id,
        delay_code: code.code,
        delay_description: code.description,
        main_category: code.main_category,
        subcategory: code.subcategory || "",
        department: code.department || "",
        availability_impact: !!code.availability_impact,
        utilisation_impact: !!code.utilisation_impact,
        external_flag: !!code.external_flag,
        reporting_treatment: code.reporting_treatment,
      });
    }

    const start = patch.start_time || record.start_time;
    const end = patch.end_time || record.end_time;
    if (end && Date.parse(end) <= Date.parse(start)) {
      return { ok: false, message: "The end time must be after the start time." };
    }
    if (end) patch.duration_minutes = minutesBetween(start, end);

    await svc.entities.DelayRecord.update(record.id, patch);
    await syncEquipmentStatus(svc, record.equipment_id);
    await audit(svc, user, {
      action: "delay.corrected",
      entity_type: "DelayRecord",
      entity_id: record.id,
      machine_no: record.machine_no,
      description: `Correction on ${record.machine_no}: ${data.reason || "no reason supplied"}`,
      metadata: { patch, reason: data.reason || "" },
    });

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* External influences                                                */
/* ------------------------------------------------------------------ */

export const createExternalEvent = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      title: z.string().min(2).max(160),
      delayCodeId: z.string(),
      startTime: z.string(),
      machineIds: z.array(z.string()).min(1),
      operationalArea: z.string().optional(),
      department: z.string().optional(),
      description: z.string().max(2000).optional(),
      siteCode: z.string().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const user = context.user;
    const fleet = await loadFleet(svc, data.siteCode);
    const code = await svc.entities.DelayCode.get(data.delayCodeId);
    const shift = resolveShift(new Date(data.startTime), fleet.shifts, fleet.config.timezone);
    const siteCode = fleet.site?.code;

    const equipmentRes = await Promise.all(data.machineIds.map((id) => svc.entities.Equipment.get(id)));
    const machines = equipmentRes.filter(Boolean);

    const event = await svc.entities.ExternalInfluenceEvent.create({
      title: data.title,
      site_code: siteCode,
      delay_code_id: code.id,
      delay_code: code.code,
      delay_description: code.description,
      subcategory: code.subcategory || "",
      start_time: data.startTime,
      status: "open",
      operational_area: data.operationalArea || "",
      department: data.department || code.department || "",
      description: data.description || "",
      affected_machine_count: machines.length,
      affected_machine_hours: 0,
      created_by_name: user?.full_name || user?.email || "",
    });

    const delayPayload = machines.map((m) => ({
      equipment_id: m.id,
      machine_no: m.machine_no,
      site_code: m.site_code || siteCode,
      category_code: m.category_code,
      category_name: m.category_name,
      delay_category_code: code.delay_category_code || "",
      delay_category_name: code.delay_category_name || code.subcategory || "",
      delay_code_id: code.id,
      delay_code: code.code,
      delay_description: code.description,
      main_category: "external_influence",
      subcategory: code.subcategory || "",
      department: data.department || code.department || "",
      availability_impact: false,
      utilisation_impact: false,
      external_flag: true,
      scheduled: false,
      reporting_treatment: code.reporting_treatment || "external_separate",
      start_time: data.startTime,
      status: "open",
      shift_name: shift?.name || "",
      shift_code: shift?.code || "",
      comments: data.description || "",
      source: "external_event",
      external_event_id: event.id,
      booked_by_name: user?.full_name || user?.email || "",
      confirmed: true,
    }));

    const created = await svc.entities.DelayRecord.bulkCreate(delayPayload);
    const createdRecords = asArray(created);

    const impactPayload = machines.map((m, i) => ({
      event_id: event.id,
      event_title: data.title,
      equipment_id: m.id,
      machine_no: m.machine_no,
      site_code: m.site_code || siteCode,
      category_code: m.category_code,
      start_time: data.startTime,
      status: "open",
      delay_record_id: createdRecords[i]?.id || "",
    }));
    await svc.entities.ExternalImpact.bulkCreate(impactPayload);

    // A machine already on breakdown keeps its breakdown status — the external
    // influence is recorded alongside it and never overwrites it.
    await Promise.all(
      machines.filter((m) => m.live_status !== "breakdown").map((m) => syncEquipmentStatus(svc, m.id))
    );

    await audit(svc, user, {
      action: "external.opened",
      entity_type: "ExternalInfluenceEvent",
      entity_id: event.id,
      description: `${data.title} opened against ${machines.length} machines`,
      metadata: { machines: machines.map((m) => m.machine_no) },
    });

    await svc.entities.Notification.create({
      title: `External influence — ${data.title}`,
      message: `${machines.length} machines affected from ${new Date(data.startTime).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
      })}.`,
      severity: "warning",
      category: "external",
      entity_type: "ExternalInfluenceEvent",
      entity_id: event.id,
      site_code: siteCode,
    });

    return { ok: true, eventId: event.id, affected: machines.length };
  });

export const closeExternalEvent = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ eventId: z.string(), endTime: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const user = context.user;
    const event = await svc.entities.ExternalInfluenceEvent.get(data.eventId);
    if (event.status === "closed") return { ok: false, message: "This event is already closed." };

    const endTime = data.endTime || nowIso();
    if (Date.parse(endTime) <= Date.parse(event.start_time)) {
      return { ok: false, message: "The restoration time must be after the start time." };
    }

    const impacts = asArray(await svc.entities.ExternalImpact.filter({ event_id: event.id }, { limit: 500 }));
    const openImpacts = impacts.filter((i) => i.status === "open");

    let machineMinutes = 0;
    for (const impact of openImpacts) {
      const minutes = minutesBetween(impact.start_time, endTime);
      machineMinutes += minutes;
      await svc.entities.ExternalImpact.update(impact.id, {
        status: "closed",
        end_time: endTime,
        duration_minutes: minutes,
      });
      if (impact.delay_record_id) {
        await svc.entities.DelayRecord.update(impact.delay_record_id, {
          status: "closed",
          end_time: endTime,
          duration_minutes: minutes,
          closed_by_name: user?.full_name || user?.email || "",
        });
      }
    }

    const closedEarlier = impacts
      .filter((i) => i.status === "closed")
      .reduce((sum, i) => sum + (i.duration_minutes || 0), 0);

    await svc.entities.ExternalInfluenceEvent.update(event.id, {
      status: "closed",
      end_time: endTime,
      duration_minutes: minutesBetween(event.start_time, endTime),
      affected_machine_hours: Math.round(((machineMinutes + closedEarlier) / 60) * 10) / 10,
      closed_by_name: user?.full_name || user?.email || "",
    });

    await Promise.all(Array.from(new Set(impacts.map((i) => i.equipment_id))).map((id) => syncEquipmentStatus(svc, id)));

    await audit(svc, user, {
      action: "external.closed",
      entity_type: "ExternalInfluenceEvent",
      entity_id: event.id,
      description: `${event.title} closed — ${Math.round((machineMinutes / 60) * 10) / 10} machine-hours released`,
    });

    return { ok: true, machineHours: Math.round((machineMinutes / 60) * 10) / 10 };
  });

export const removeImpact = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ impactId: z.string(), endTime: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const user = context.user;
    const impact = await svc.entities.ExternalImpact.get(data.impactId);
    if (impact.status === "closed") return { ok: false, message: "This machine is already released." };

    const endTime = data.endTime || nowIso();
    const minutes = minutesBetween(impact.start_time, endTime);

    await svc.entities.ExternalImpact.update(impact.id, {
      status: "closed",
      end_time: endTime,
      duration_minutes: minutes,
      notes: "Released individually",
    });
    if (impact.delay_record_id) {
      await svc.entities.DelayRecord.update(impact.delay_record_id, {
        status: "closed",
        end_time: endTime,
        duration_minutes: minutes,
        closed_by_name: user?.full_name || user?.email || "",
      });
    }
    await syncEquipmentStatus(svc, impact.equipment_id);
    await audit(svc, user, {
      action: "external.machine_released",
      entity_type: "ExternalImpact",
      entity_id: impact.id,
      machine_no: impact.machine_no,
      description: `${impact.machine_no} released from ${impact.event_title}`,
    });

    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Scheduled procedural delays                                        */
/* ------------------------------------------------------------------ */

export const generateSchedules = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ date: z.string().optional(), siteCode: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    return runSchedules(svc, { date: data.date, siteCode: data.siteCode, actor: context.user });
  });

/* ------------------------------------------------------------------ */
/* Notifications                                                      */
/* ------------------------------------------------------------------ */

export const markNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ ids: z.array(z.string()).optional() }))
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    if (data.ids && data.ids.length) {
      await Promise.all(data.ids.map((id) => svc.entities.Notification.update(id, { read: true })));
    } else {
      await svc.entities.Notification.updateMany({ read: false }, { $set: { read: true } });
    }
    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/* Delay library import                                               */
/* ------------------------------------------------------------------ */

const mainFromTreatment = (t) =>
  t === "availability_loss" ? "availability_loss" : t === "external_separate" ? "external_influence" : "utilisation_loss";

export const importDelayCodes = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ fileUri: z.string().max(500) }))
  .handler(async ({ data, context }) => {
    if (context.user?.role !== "admin") {
      return { ok: false, message: "Only administrators can import delay codes." };
    }
    const svc = await serviceData(context);
    // shortcut: AI file extraction exists only on Base44; a spreadsheet parser replaces it before cut-over.
    if (!svc.integrations) {
      return { ok: false, message: "Delay code import is not available on this server yet." };
    }

    const extracted = await svc.integrations.Core.ExtractDataFromUploadedFile({
      file_url: data.fileUri,
      json_schema: {
        type: "object",
        properties: {
          rows: {
            type: "array",
            items: {
              type: "object",
              properties: {
                code: { type: "string" },
                description: { type: "string" },
                category: { type: "string" },
                department: { type: "string" },
                availability_impact: { type: "boolean" },
                utilisation_impact: { type: "boolean" },
              },
              required: ["description"],
            },
          },
        },
        required: ["rows"],
      },
    });

    if (extracted?.status !== "success") {
      return { ok: false, message: extracted?.details || "The file could not be read." };
    }

    const rows = extracted.output?.rows || [];
    const fleet = await loadFleet(svc);
    const cats = fleet.delayCategories;
    const existing = asArray(await svc.entities.DelayCode.list());
    const usedCodes = new Set(existing.map((c) => (c.code || "").toUpperCase()));
    const usedDescriptions = new Set(existing.map((c) => (c.description || "").toLowerCase()));

    const payload = [];
    rows.forEach((r) => {
      const description = (r.description || "").trim();
      if (!description || usedDescriptions.has(description.toLowerCase())) return;
      const wanted = (r.category || "").toLowerCase();
      const cat =
        cats.find((c) => (c.code || "").toLowerCase() === wanted || (c.name || "").toLowerCase() === wanted) ||
        cats.find((c) => c.code === "OPS") ||
        cats[0];
      let code = (r.code || description).toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 24);
      if (usedCodes.has(code)) code = `${code}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
      usedCodes.add(code);
      usedDescriptions.add(description.toLowerCase());
      payload.push({
        code,
        description,
        delay_category_code: cat?.code || "",
        delay_category_name: cat?.name || "",
        main_category: mainFromTreatment(cat?.reporting_treatment),
        subcategory: cat?.name || "",
        department: r.department || "",
        equipment_categories: [],
        availability_impact: r.availability_impact ?? !!cat?.availability_impact,
        utilisation_impact: r.utilisation_impact ?? !!cat?.utilisation_impact,
        external_flag: !!cat?.external_flag,
        scheduled: false,
        reporting_treatment: cat?.reporting_treatment || "utilisation_loss",
        priority: 50,
        quick_pick: false,
        active: true,
      });
    });

    if (!payload.length) {
      return { ok: true, created: 0, skipped: rows.length, message: "No new reasons found in the file." };
    }

    await svc.entities.DelayCode.bulkCreate(payload);
    await audit(svc, context.user, {
      action: "delay_codes.imported",
      entity_type: "DelayCode",
      description: `${payload.length} delay codes imported`,
    });

    return { ok: true, created: payload.length, skipped: rows.length - payload.length };
  });