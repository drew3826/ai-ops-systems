import type { Stage } from "./airtable/schema";

export type Collaborator = { id: string; name: string; email: string };
export type Attachment = { url: string; filename: string; thumb: string | null };

export type Client = {
  id: string;
  name: string;
  status: "Active" | "Paused" | "Offboarded" | null;
  owner: Collaborator | null;
  driveLink: string | null;
  slackLink: string | null;
  copyBrief: string | null;
  salesCall: string | null;
  onboardingDoc: string | null;
  website: string | null;
  lpAudit: string | null;
  lpAuditDate: string | null;
  adAccount: string | null;
  contract: string | null;
  notes: string | null;
  formSubmitted: string | null;
  batchIds: string[];
  purchaseIds: string[];
  onboardingIds: string[];
  taskIds: string[];
  creditRemaining: number | null;
  adsLeft: number | null;
  lastDelivery: string | null;
  learnings: string | null;
  learningsFiles: Attachment[];
};

export type HubRecord = {
  id: string;
  createdTime: string;
  formSubmitted: string | null;
  clientIds: string[];
  intakeIds: string[];
};

export type Gates = {
  scriptsSent: boolean;
  scriptsApproved: boolean;
  rawSent: boolean;
  rawApproved: boolean;
  delivered: boolean;
  approved: boolean;
};

export type Batch = {
  id: string;
  name: string;
  clientIds: string[];
  purchaseIds: string[];
  stage: Stage | null;
  numAds: number | null;
  dueDate: string | null;
  scripts: string | null;
  finishedLink: string | null;
  editingScope: string | null;
  createdAt: string;
  filmedCount: number | null;
  editedCount: number | null;
  payout: number | null;
  notes: string | null;
  assignmentIds: string[];
  gates: Gates;
  at: {
    scriptsSent: string | null;
    scriptsApproved: string | null;
    rawSent: string | null;
    rawApproved: string | null;
    delivered: string | null;
    approved: string | null;
    filmingStarted: string | null;
    filmingDone: string | null;
    editingStarted: string | null;
    editingDone: string | null;
  };
  // §4b
  batchBrief: string | null;
  creatorRequirements: string | null;
  rawFootageLink: string | null;
  productNeeded: boolean;
  shipsTo: string | null;
  trackingLink: string | null;
  shippedAt: string | null;
  productReceived: boolean;
  scriptRevisionRounds: number;
  editDueDate: string | null;
  qaChecks: string[];
  qaPassedBy: string | null;
  revisionRequested: boolean;
  revisionNotes: string | null;
};

export type Purchase = {
  id: string;
  name: string;
  clientIds: string[];
  date: string | null;
  adsPurchased: number | null;
  amount: number | null;
  orderStatus: string | null;
  packageType: string | null;
  editingScope: string | null;
  notes: string | null;
  batchIds: string[];
  createdTime: string;
  // §4b
  structure: string | null;
  hooks: number | null;
  bodies: number | null;
  ctas: number | null;
  customDealNotes: string | null;
  packageConfirmed: boolean;
  confirmedBy: string | null;
  confirmedAt: string | null;
  agentDraft: string | null;
};

export type Assignment = {
  id: string;
  name: string;
  personIds: string[];
  batchIds: string[];
  role: string | null;
  numAds: number | null;
  payout: number | null;
  paid: string | null;
  status: string | null;
  dueDate: string | null;
  doneAt: string | null;
  assignedAt: string;
  scriptsAssigned: string | null;
  sendToCreator: boolean;
  sentToCreator: string | null;
  paymentStatus: string | null;
};

export type Creator = {
  id: string;
  name: string;
  role: string | null;
  active: boolean;
  openAssignments: number;
  notes: string | null;
  gender: string | null;
  ageRange: string | null;
  location: string | null;
  photo: string | null;
};

export type Task = {
  id: string;
  name: string;
  clientIds: string[];
  batchIds: string[];
  dueDate: string | null;
  status: string | null;
  owner: string | null;
  notes: string | null;
  url: string | null;
};

export type Snapshot = {
  fetchedAt: string;
  newFields: Record<string, Record<string, string>>;
  clients: Client[];
  hubs: HubRecord[];
  batches: Batch[];
  purchases: Purchase[];
  assignments: Assignment[];
  creators: Creator[];
  tasks: Task[];
};
