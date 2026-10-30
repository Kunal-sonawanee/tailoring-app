// English is the key source of truth. mr.ts and hi.ts must have every key (TypeScript enforces it).
// Use {name}-style placeholders. Never write Devanagari digits (०-९) in any language: always 0-9.
export const en = {
  // common
  save: "Save",
  cancel: "Cancel",
  back: "Back",
  edit: "Edit",
  delete: "Delete",
  open: "Open",
  loading: "Loading…",
  retry: "Try again",
  errOffline: "No internet. Try again.",
  errServer: "Something went wrong. Try again.",
  errNotFound: "Not found. It may have been deleted.",
  inch: "in",

  // login
  whoAreYou: "Who are you?",
  enterPin: "Enter PIN",
  changeUser: "Change",
  unlock: "Open",
  wrongPin: "Wrong PIN. {n} tries left.",
  locked: "Too many wrong PINs. Try again in {min} minutes.",

  // home
  searchPlaceholder: "Name, mobile or number",
  newCustomer: "New customer",
  recentCustomers: "Recent customers",
  results: "Results",
  noResults: "No customer found",
  noCustomers: "No customers yet",
  settings: "Settings",

  // customer
  customerNo: "No.",
  name: "Name",
  mobile: "Mobile",
  area: "Area",
  notes: "Notes",
  call: "Call",
  whatsapp: "WhatsApp",
  noMobile: "No mobile number",
  mobileInvalid: "Enter a 10-digit mobile number",
  mobileOptional: "optional",
  dupMobile: "This number is already saved for:",
  dupMobileHint: "Same family? You can still save.",
  noTaken: "No. {n} is already used. Choose another.",
  nameRequired: "Enter the name",
  noRequired: "Enter a number",
  newCustomerTitle: "New customer",
  editCustomerTitle: "Edit customer",
  saveAndMeasure: "Save & measure",
  editDetails: "Edit",
  deleteCustomer: "Delete customer",
  deleteConfirm: "Delete {name} and all their measurements? This cannot be undone from the app.",
  deleted: "Customer deleted",
  measurements: "Measurements",

  // measurements
  takeMeasurement: "Take measurements",
  newMeasurement: "New measurements",
  chooseGarment: "Which garment?",
  history: "Old ({n})",
  historyTitle: "Old measurements",
  takenOn: "Taken on {date}",
  latest: "Latest",
  noMeasurementsFor: "No {garment} measurements yet",
  sendToKarigar: "Send to karigar",
  previous: "Last",
  copyAllPrevious: "Copy all last values",
  note: "Note",
  notePlaceholder: "e.g. dori at the back",
  next: "Next",
  saved: "Saved",
  checkValue: "Check: {v} looks unusual",
  notANumber: "Not a number",
  enterOneValue: "Enter at least one measurement",
  leaveUnsaved: "Leave without saving?",
  fixErrors: "Fix the red field first",

  // settings
  language: "Language",
  loggedInAs: "Logged in as {name}",
  logout: "Log out",
  version: "Version {v}",
} as const;

export type DictKey = keyof typeof en;
export type Dict = Record<DictKey, string>;
