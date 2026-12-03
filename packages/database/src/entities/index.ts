export { User } from "./user.entity";
export { Session } from "./session.entity";
export { Account } from "./account.entity";
export { Verification } from "./verification.entity";
export { Passkey } from "./passkey.entity";
export { SiteHome } from "./site-home.entity";
export { Person } from "./person.entity";
export { TrainingSlot } from "./training-slot.entity";
export { Event } from "./event.entity";
export { Post } from "./post.entity";
export { GalleryItem } from "./gallery-item.entity";
export { ContactSettings } from "./contact-settings.entity";
export type { OpeningHourEntry } from "./contact-settings.entity";
export { Enrollment } from "./enrollment.entity";
export { ModuleFlag } from "./module-flag.entity";

import { User } from "./user.entity";
import { Session } from "./session.entity";
import { Account } from "./account.entity";
import { Verification } from "./verification.entity";
import { Passkey } from "./passkey.entity";
import { SiteHome } from "./site-home.entity";
import { Person } from "./person.entity";
import { TrainingSlot } from "./training-slot.entity";
import { Event } from "./event.entity";
import { Post } from "./post.entity";
import { GalleryItem } from "./gallery-item.entity";
import { ContactSettings } from "./contact-settings.entity";
import { Enrollment } from "./enrollment.entity";
import { ModuleFlag } from "./module-flag.entity";

/** All TypeORM entities registered with the DataSource / Nest TypeOrmModule. */
export const entities = [
  User,
  Session,
  Account,
  Verification,
  Passkey,
  SiteHome,
  Person,
  TrainingSlot,
  Event,
  Post,
  GalleryItem,
  ContactSettings,
  Enrollment,
  ModuleFlag,
] as const;
