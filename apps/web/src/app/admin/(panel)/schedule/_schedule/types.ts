
export type SlotModality = { id: string; name: string; slug: string };

export type Slot = {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
  modality: string;
  modalityId?: string | null;
  modalityIds?: string[];
  modalities?: SlotModality[];
  level?: string | null;
  note?: string | null;
  sortOrder?: number;
  published?: boolean;
  overlapWarnings?: string[];
};

export type ExceptionKind = "CLOSED" | "SPECIAL_HOURS";

export type ScheduleExceptionRow = {
  id: string;
  startDate: string;
  endDate: string;
  kind: ExceptionKind;
  title: string;
  note?: string | null;
  specialStartTime?: string | null;
  specialEndTime?: string | null;
  published?: boolean;
};

export type PanelTab = "slots" | "exceptions";
