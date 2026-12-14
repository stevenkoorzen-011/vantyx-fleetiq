import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { serviceData } from "@/server/data";
import { resolveShift } from "@/lib/shift";
import { asArray, nowIso, minutesBetween, loadFleet, syncEquipmentStatus, audit } from "@/lib/fleet-ops";

/* ------------------------------------------------------------------ */
/* Fleet list — add and remove equipment                              */
/* ------------------------------------------------------------------ */

export const createEquipment = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      machineNo: z.string().min(1).max(40),
      categoryCode: z.string().min(1),
      description: z.string().max(200).optional(),
      manufacturer: z.string().max(120).optional(),
      model: z.string().max(120).optional(),
      department: z.string().max(120).optional(),
      operationalArea: z.string().max(120).optional(),
      engineHours: z.number().min(0).optional(),
      siteCode: z.string().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    if (context.user?.role !== "admin") {
      return { ok: false, message: "Only administrators can add equipment to the fleet." };
    }
    const svc = await serviceData(context);
    const fleet = await loadFleet(svc, data.siteCode);
    const siteCode = fleet.site?.code;
    const machineNo = data.machineNo.trim().toUpperCase();

    const existing = asArray(await svc.entities.Equipment.filter({ machine_no: machineNo }, { limit: 5 })).filter(
      (m) => !siteCode || !m.site_code || m.site_code === siteCode
    );
    if (existing.length) {
      return { ok: false, message: `${machineNo} is already in the fleet.` };
    }

    const category = fleet.categories.find((c) => c.code === data.categoryCode);
    if (!category) return { ok: false, message: "Select a valid equipment category." };

    const machine = await svc.entities.Equipment.create({
      machine_no: machineNo,
      site_code: siteCode,
      category_code: category.code,
      category_name: category.name,
      description: data.description || "",
      manufacturer: data.manufacturer || "",
      model: data.model || "",
      department: data.department || "",
      operational_area: data.operationalArea || "",
      lifecycle_status: "active",
      reporting_include: true,
      live_status: "available",
      engine_hours: data.engineHours || 0,
      is_starter: false,
    });

    await audit(svc, context.user, {
      action: "equipment.added",
      entity_type: "Equipment",
      entity_id: machine.id,
      machine_no: machineNo,
      description: `${machineNo} added to the fleet`,
    });

    return { ok: true, machineNo };
  });

export const setEquipmentLifecycle = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ equipmentId: z.string(), action: z.enum(["remove", "restore"]) }))
  .handler(async ({ data, context }) => {
    if (context.user?.role !== "admin") {
      return { ok: false, message: "Only administrators can change the fleet list." };
    }
    const svc = await serviceData(context);
    const machine = await svc.entities.Equipment.get(data.equipmentId);
    const removing = data.action === "remove";

    if (removing) {
      const running = asArray(
        await svc.entities.ProductionSession.filter(
          { equipment_id: machine.id, status: "running" },
          { limit: 1 }
        )
      );
      if (running.length) {
        return { ok: false, message: `Stop ${machine.machine_no} before removing it from the fleet.` };
      }
    }

    await svc.entities.Equipment.update(machine.id, {
      lifecycle_status: removing ? "inactive" : "active",
      live_status: removing ? "inactive" : "available",
      live_delay_reason: removing ? "" : machine.live_delay_reason || "",
    });

    await audit(svc, context.user, {
      action: removing ? "equipment.removed" : "equipment.restored",
      entity_type: "Equipment",
      entity_id: machine.id,
      machine_no: machine.machine_no,
      description: `${machine.machine_no} ${removing ? "removed from" : "restored to"} the fleet`,
    });

    return { ok: true, machineNo: machine.machine_no };
  });

/* ------------------------------------------------------------------ */
/* Production — an operator takes a machine and later stops it        */
/* ------------------------------------------------------------------ */

export const startProduction = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      equipmentId: z.string(),
      operatorName: z.string().min(2).max(120),
      operatorNumber: z.string().min(1).max(40),
      engineHours: z.number().min(0).optional(),
      siteCode: z.string().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const user = context.user;
    const fleet = await loadFleet(svc, data.siteCode);
    const machine = await svc.entities.Equipment.get(data.equipmentId);

    if (machine.lifecycle_status === "inactive") {
      return { ok: false, message: `${machine.machine_no} is not in the active fleet.` };
    }

    const running = asArray(
      await svc.entities.ProductionSession.filter(
        { equipment_id: machine.id, status: "running" },
        { limit: 5 }
      )
    );
    if (running.length) {
      return {
        ok: false,
        message: `${machine.machine_no} is already in production with ${running[0].operator_name} since ${new Date(
          running[0].start_time
        ).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.`,
      };
    }

    const open = asArray(
      await svc.entities.DelayRecord.filter(
        { equipment_id: machine.id, status: { $ne: "closed" } },
        { limit: 20 }
      )
    );
    if (open.length) {
      return {
        ok: false,
        message: `${machine.machine_no} has an open booking (${open[0].delay_description}). Close it before starting production.`,
      };
    }

    const startTime = nowIso();
    const startHours = data.engineHours ?? machine.engine_hours ?? 0;
    const shift = resolveShift(new Date(startTime), fleet.shifts, fleet.config.timezone);

    const session = await svc.entities.ProductionSession.create({
      equipment_id: machine.id,
      machine_no: machine.machine_no,
      site_code: machine.site_code || fleet.site?.code,
      category_code: machine.category_code,
      category_name: machine.category_name,
      operator_name: data.operatorName.trim(),
      operator_number: data.operatorNumber.trim(),
      start_time: startTime,
      engine_hours_start: startHours,
      status: "running",
      shift_name: shift?.name || "",
      shift_code: shift?.code || "",
      started_by_name: user?.full_name || user?.email || "",
    });

    await svc.entities.Equipment.update(machine.id, {
      live_status: "operating",
      live_delay_reason: "",
      live_delay_start: "",
      current_delay_id: "",
      operator_name: data.operatorName.trim(),
      operator_number: data.operatorNumber.trim(),
      production_start: startTime,
      current_session_id: session.id,
      engine_hours: startHours,
    });

    await audit(svc, user, {
      action: "production.started",
      entity_type: "ProductionSession",
      entity_id: session.id,
      machine_no: machine.machine_no,
      description: `${data.operatorName} (${data.operatorNumber}) started production on ${machine.machine_no}`,
    });

    return { ok: true, machineNo: machine.machine_no, operatorName: data.operatorName.trim() };
  });

export const stopProduction = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      equipmentId: z.string(),
      engineHours: z.number().min(0),
      comments: z.string().max(1000).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const svc = await serviceData(context);
    const user = context.user;
    const machine = await svc.entities.Equipment.get(data.equipmentId);

    const running = asArray(
      await svc.entities.ProductionSession.filter(
        { equipment_id: machine.id, status: "running" },
        { limit: 5 }
      )
    );
    const session = running[0];
    if (!session) {
      return { ok: false, message: `${machine.machine_no} is not in production.` };
    }

    const startHours = session.engine_hours_start || 0;
    if (data.engineHours < startHours) {
      return { ok: false, message: `Engine hours cannot be below the start reading of ${startHours}.` };
    }

    const endTime = nowIso();
    const used = Math.round((data.engineHours - startHours) * 10) / 10;

    await svc.entities.ProductionSession.update(session.id, {
      status: "closed",
      end_time: endTime,
      duration_minutes: minutesBetween(session.start_time, endTime),
      engine_hours_end: data.engineHours,
      engine_hours_used: used,
      stopped_by_name: user?.full_name || user?.email || "",
      comments: data.comments || "",
    });

    await svc.entities.Equipment.update(machine.id, {
      engine_hours: data.engineHours,
      operator_name: "",
      operator_number: "",
      production_start: "",
      current_session_id: "",
    });

    // Breakdown, delay and standby states take over from here.
    await syncEquipmentStatus(svc, machine.id);

    await audit(svc, user, {
      action: "production.stopped",
      entity_type: "ProductionSession",
      entity_id: session.id,
      machine_no: machine.machine_no,
      description: `${machine.machine_no} stopped — ${used} engine hours logged`,
    });

    return {
      ok: true,
      machineNo: machine.machine_no,
      engineHoursUsed: used,
      engineHours: data.engineHours,
    };
  });