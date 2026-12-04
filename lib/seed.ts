import type { CampusNotice, EmergencyContact, Role, User } from "./types";

export const ROLE_LABEL: Record<Role, string> = {
  ON_CAMPUS_STUDENT: "On-campus student",
  OFF_CAMPUS_STUDENT: "Off-campus student",
  COMMUTER: "Commuter",
  FACULTY: "Faculty",
  OFFICER: "Campus Security Officer",
};

/** Demo accounts. Fake names and 555 numbers: no real people. */
export const SEED_USERS: User[] = [
  { id: "u-oncampus", role: "ON_CAMPUS_STUDENT", name: "Aisha Khan", phone: "312-555-0101", email: "akhan@hawk.example.edu" },
  {
    id: "u-offcampus",
    role: "OFF_CAMPUS_STUDENT",
    name: "Wei Zhang",
    phone: "312-555-0102",
    email: "wzhang@hawk.example.edu",
    homeLocation: { lat: 41.8445, lng: -87.619, label: "Apartment near 29th & King Dr" },
  },
  { id: "u-commuter", role: "COMMUTER", name: "Diego Ramirez", phone: "312-555-0103", email: "dramirez@hawk.example.edu" },
  { id: "u-faculty", role: "FACULTY", name: "Dr. Priya Nair", phone: "312-555-0104", email: "pnair@example.edu" },
  { id: "u-officer", role: "OFFICER", name: "Officer J. Brooks", phone: "312-555-0199", email: "jbrooks@example.edu" },
];

export const SEED_CONTACTS: EmergencyContact[] = [
  { id: "c-1", userId: "u-oncampus", name: "Sara Khan", phone: "312-555-0141", relationship: "Sister" },
  { id: "c-2", userId: "u-offcampus", name: "Li Zhang", phone: "312-555-0142", relationship: "Parent" },
  { id: "c-3", userId: "u-commuter", name: "Maria Ramirez", phone: "312-555-0143", relationship: "Parent" },
  { id: "c-4", userId: "u-faculty", name: "Arun Nair", phone: "312-555-0144", relationship: "Spouse" },
];

export function seedNotices(now: number): CampusNotice[] {
  return [
    {
      id: "n-seed-1",
      title: "Construction on State St",
      body: "Sidewalk closed between 33rd and 34th. Use the east side.",
      severity: "ADVISORY",
      createdAt: now - 3 * 3600_000,
      createdBy: "Public Safety",
    },
    {
      id: "n-seed-2",
      title: "Thefts near 35th St Red Line",
      body: "Several phone thefts reported this week. Keep phones out of sight on the platform.",
      severity: "WARNING",
      createdAt: now - 26 * 3600_000,
      createdBy: "Public Safety",
    },
  ];
}
