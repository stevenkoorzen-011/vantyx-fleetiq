# Vantyx FLEETIQ — Version 1.0 Testing Readiness Report

Generated: 2026-12-14 · Vantyx Systems · See What Others Miss.

This report separates what was **changed and code-reviewed** from what has **actually been executed against live data**. No test is marked PASS unless its result was observed.

---

## A. Completed in this update

| Area | Change |
| --- | --- |
| KPI definitions | `mechanicallyAvailable` derived in the KPI engine as active fleet − breakdowns. Only an availability-loss event removes mechanical availability; operational, external and communication delays do not. |
| Video Wall KPIs | Nine headline cards: Total TMMs, Operating, Mechanically available, Available / standby, Mechanically unavailable, Operational delays, External influence, Fleet availability %, Fleet utilisation %. |
| KPI clarity | The two percentages are marked as shift figures and the calculation basis is printed under the band: `(scheduled h − loss h) ÷ scheduled h`. Machine counts are labelled as live. |
| Fleet cards | Each fleet now shows Total / Operating / Standby / Unavailable, target and floor, and a target marker on the progress bar. |
| TMM status board | Moved above the charts, larger tiles (machine number at 18px), status, active reason and live duration. Panel header states operating vs standing counts. |
| Stale data | A "Stale — refresh failed" flag appears when the last successful refresh is older than two refresh cycles or the latest attempt errored. |
| Video Wall header | Logo shown without the black plate (blended into the header), aligned with the FLEETIQ product name, compact. |
| Timeline summary | "Confirmed operating" replaced by "Operating (derived)" with the basis stated, because FLEETIQ records delays, not production. Duplicate "Unconfirmed" card removed. |
| Consistency | Command Centre and Dispatch relabelled from "Available" to "Available / standby" and "Standby". |

**No entity schema changed, no records were deleted, no migration was run.**

---

## B. Outstanding issues and limitations

1. **No company-level tenant isolation.** Data is separated by `site_code`, not by customer organisation. There is no Company entity or company field on records. Multi-customer separation is therefore **not** implemented and must not be claimed.
2. **Operating hours are derived.** FLEETIQ stores delays, not production counters. "Operating (derived)" = shift length − recorded downtime. It is labelled as such everywhere.
3. **External influence treatment is configurable.** If a site sets `external_treatment = availability_loss`, external downtime reduces the availability percentage by design. The live status model never does.
4. **Excel export** is CSV only (opens in Excel). No native .xlsx writer.
5. **Live status is derived from delay records**, so it is only as current as the bookings.

---

## C. Test results

| Group | Test | Result |
| --- | --- | --- |
| A | Book mechanical breakdown, machine turns red | NOT TESTED |
| A | Availability recalculation on close | NOT TESTED |
| A | Timeline reflects the event | NOT TESTED |
| B | Plant Not Running shows purple, mechanical availability unchanged | NOT TESTED |
| B | No Radio Signal / STRATA classification | NOT TESTED |
| C | Bulk booking creates linked records and closes together | NOT TESTED |
| D | Timeline visible on opening Machine Details | PASS (code) / NOT TESTED (runtime) |
| D | Overlap handling and shift navigation | NOT TESTED |
| E | Nine KPI counts reconcile to fleet total | NOT TESTED |
| E | Refresh, full-screen, fleet filters | NOT TESTED |
| F | Role and site restrictions | NOT TESTED |
| F | Customer data isolation | BLOCKED — no tenant field exists |
| F | Audit logs | NOT TESTED |
| G | Shift / daily / monthly reports and CSV / print | NOT TESTED |

---

## D. Data integrity

- No schema changes, no deletes, no destructive migrations in this update.
- All changes are additive: one computed field, presentation changes, and one corrected derived value.
- Historical bookings and classifications are untouched.
- Existing record identifiers preserved.

---

## E. Security

- Entity access rules are configured on all operational entities (role-based read; admin-only configuration writes; creator-or-admin on delay corrections).
- Site scoping is applied in every server function through the active site.
- **Unresolved:** no company/tenant boundary. Two customers on the same instance would share the site namespace. Required before commercial sale.
- Not yet verified by execution: that a `user` role cannot read another site's records through a direct API call.

---

## F. Recommendation

**Ready for controlled testing, not for commercial release.**

The application is suitable for the five planned testing stages with test data, provided that no live operational decisions depend on it until Groups A–G are executed and the calculation and permission results are signed off. Commercial multi-customer deployment requires the company/tenant boundary before any customer onboarding.