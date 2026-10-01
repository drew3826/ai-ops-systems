// Airtable map (spec §4). Existing fields are pinned by ID; §4b fields are
// resolved by name at runtime from the schema API, so the app keeps working
// (with those features disabled) until Drew adds them.

export const BASE_ID = "appXXXXXXXXXXXXXX";

export const T = {
  clients: "tbl00000000000001",
  onboardingHub: "tbl00000000000002",
  intake: "tbl00000000000003",
  batches: "tbl00000000000004",
  purchases: "tbl00000000000005",
  assignments: "tbl00000000000101",
  creators: "tbl00000000000006",
  tasks: "tbl00000000000007",
  whop: "tbl00000000000102",
} as const;
export type TableKey = keyof typeof T;

// Existing fields (§4a), by ID.
export const F = {
  clients: {
    name: "fld00000000000001",
    status: "fld00000000000002",
    owner: "fld00000000000003",
    driveLink: "fld00000000000004",
    slackLink: "fld00000000000005",
    copyBrief: "fld00000000000006",
    salesCall: "fld00000000000007",
    onboardingDoc: "fld00000000000008",
    website: "fld00000000000009",
    lpAudit: "fld00000000000010", // latest landing page audit (lp-audit/record.py fills it)
    lpAuditDate: "fld00000000000011",
    adAccount: "fld00000000001001",
    contract: "fld00000000000012",
    notes: "fld00000000000013",
    formSubmitted: "fld00000000000014",
    batches: "fld00000000000015",
    purchases: "fld00000000001002",
    creditRemaining: "fld00000000000016",
    adsLeft: "fld00000000000017",
    lastDelivery: "fld00000000000018",
    onboarding: "fld00000000001003",
    tasks: "fld00000000000019",
  },
  hub: {
    name: "fld00000000000020",
    createdTime: "fld00000000000021",
    formSubmitted: "fld00000000000022",
    client: "fld00000000000023",
    intake: "fld00000000000024",
    slackLink: "fld00000000000025",
  },
  batches: {
    name: "fld00000000000026",
    client: "fld00000000000027",
    purchase: "fld00000000000028",
    stage: "fld00000000000029",
    numAds: "fld00000000000030",
    dueDate: "fld00000000000031",
    scripts: "fld00000000000032",
    finishedLink: "fld00000000000033",
    editingScope: "fld00000000000034",
    createdAt: "fld00000000000035",
    filmedCount: "fld00000000000036",
    editedCount: "fld00000000000037",
    payout: "fld00000000000038",
    notes: "fld00000000000039",
    assignments: "fld00000000000040",
    // gates (app checks these)
    scriptsSent: "fld00000000000041",
    scriptsApproved: "fld00000000000042",
    rawSent: "fld00000000000043",
    rawApproved: "fld00000000000044",
    delivered: "fld00000000000045",
    approved: "fld00000000000046",
    // timestamps (read-only for the app)
    scriptsSentAt: "fld00000000000047",
    scriptsApprovedAt: "fld00000000000048",
    rawSentAt: "fld00000000000049",
    rawApprovedAt: "fld00000000000050",
    deliveredAt: "fld00000000000051",
    approvedAt: "fld00000000000052",
    filmingStartedAt: "fld00000000001004",
    filmingDoneAt: "fld00000000000053",
    editingStartedAt: "fld00000000000054",
    editingDoneAt: "fld00000000000055",
  },
  purchases: {
    name: "fld00000000000056",
    client: "fld00000000000057",
    date: "fld00000000000058",
    adsPurchased: "fld00000000000059",
    amount: "fld00000000000060",
    orderStatus: "fld00000000000061",
    packageType: "fld00000000000062",
    editingScope: "fld00000000000063",
    notes: "fld00000000000064",
    batches: "fld00000000000065",
  },
  assignments: {
    name: "fld00000000000066",
    person: "fld00000000000067",
    batch: "fld00000000001005",
    role: "fld00000000000068",
    numAds: "fld00000000000069",
    payout: "fld00000000000070",
    paid: "fld00000000000071",
    status: "fld00000000000072",
    dueDate: "fld00000000000073",
    doneAt: "fld00000000000074",
    assignedAt: "fld00000000000075",
    scriptsAssigned: "fld00000000000076",
    sendToCreator: "fld00000000000077",
    sentToCreator: "fld00000000001006",
    notes: "fld00000000000078",
  },
  creators: {
    name: "fld00000000000079",
    role: "fld00000000000080",
    active: "fld00000000000081",
    openAssignments: "fld00000000000082",
    notes: "fld00000000000083",
  },
  tasks: {
    name: "fld00000000000084",
    client: "fld00000000000085",
    batch: "fld00000000000086",
    dueDate: "fld00000000001007",
    status: "fld00000000000087",
    owner: "fld00000000000088",
    notes: "fld00000000000089",
    url: "fld00000000000090",
  },
} as const;

// §4b fields, by exact name. Resolved to IDs via the schema API.
export const NEW_FIELDS = {
  purchases: [
    "Structure",
    "Hooks",
    "Bodies",
    "CTAs",
    "Custom Deal Notes",
    "Package Confirmed",
    "Confirmed By",
    "Confirmed At",
    "Agent Draft",
  ],
  clients: ["Learnings", "Learnings Files"],
  batches: [
    "Batch Brief",
    "Creator Requirements",
    "Raw Footage Link",
    "Product Needed",
    "Ships To",
    "Tracking Link",
    "Shipped At",
    "Product Received",
    "Script Revision Rounds",
    "Edit Due Date",
    "QA Checks",
    "QA Passed By",
    "Revision Requested",
    "Revision Notes",
  ],
  assignments: ["Payment Status"],
  creators: ["Gender", "Age Range", "Location", "Photo"],
} as const satisfies Partial<Record<TableKey, readonly string[]>>;

export type NewFieldName<K extends keyof typeof NEW_FIELDS> = (typeof NEW_FIELDS)[K][number];

// New select options on existing Package Type (§4b).
export const NEW_PACKAGE_TYPES = ["10 Ads", "20 Ads", "20-Ad Modular", "UGC Retainer (20/mo)"] as const;

// §1.6: never display or write.
export const HIDDEN_FIELD_PATTERNS = [/^zz /, /^Now Helper$/, /^Ads if Live$/, /^Ads if Open$/, /^Is Active$/];

// Stage options, exactly as in Airtable.
export const STAGES = [
  "Queued",
  "Scripting",
  "Scripts With Client",
  "Ready To Film",
  "Filming",
  "Raw With Client",
  "Editing",
  "Delivered",
  "Approved",
  "Live",
] as const;
export type Stage = (typeof STAGES)[number];

// §7 QA checklist (QA Checks option names).
export const QA_CHECKS = [
  "Hook, body, and CTA match the approved script",
  "Brand name, product, offer, and price are correct",
  "Captions have no typos and sit inside Meta safe zones",
  "9:16 format, length within spec",
  "Audio is level, no dead air or glitchy jump cuts",
  "No claims Meta would reject",
  "File named correctly and in the Finished folder",
] as const;
