"use client";

import { AdminToast } from "@/components/admin/admin-toast";
import { SITE_LIMITS_COPY, SiteLimitsCard } from "@/components/admin/site-limits-card";
import { ExceptionModal } from "./_schedule/exception-modal";
import { ExceptionsList } from "./_schedule/exceptions-list";
import { ScheduleHeader } from "./_schedule/schedule-header";
import { SlotModal } from "./_schedule/slot-modal";
import { SlotsList } from "./_schedule/slots-list";
import { useSchedule } from "./_schedule/use-schedule";

/** Horários. The state lives in useSchedule; each part is in ./_schedule. */
export default function AdminSchedulePage() {
  const screen = useSchedule();
  const { tab, slotModalOpen, exceptionModalOpen, toast, dismiss } = screen;

  return (
    <div className="space-y-8">
      <ScheduleHeader screen={screen} />

      {tab === "slots" ? <SlotsList screen={screen} /> : <ExceptionsList screen={screen} />}

      {slotModalOpen ? <SlotModal screen={screen} /> : null}

      {exceptionModalOpen ? <ExceptionModal screen={screen} /> : null}

      <div className="max-w-3xl">
        <SiteLimitsCard
          testId="schedule-notice-limits"
          title={SITE_LIMITS_COPY.scheduleTitle}
          fields={[
            {
              key: "scheduleNoticeDaysAhead",
              label: SITE_LIMITS_COPY.scheduleNoticeDays,
              help: SITE_LIMITS_COPY.scheduleNoticeDaysHelp,
            },
          ]}
        />
      </div>

      <AdminToast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
