/**
 * Parts of the product hidden for now at SBP's request (December 2026). The
 * data and pages stay; flip a flag back to true to show them again.
 */

/** The regional minimum wage (UMK) per site. */
export const SHOW_UMK = false;

/** Salary bands per job level (Settings › Salary Structure, band hints and columns). */
export const SHOW_SALARY_BAND = false;

/** Department cost centre codes and cost type (direct or indirect). */
export const SHOW_COST_CENTER = false;

/** Importing transfers from a spreadsheet (Employee transfer › Import). */
export const SHOW_TRANSFER_IMPORT = false;

/** The Bank Transfer tab on a payroll or THR run (steps, source account, file preview). Every
 * salary account is BCA, so the Download menu and Mark as Paid are enough. */
export const SHOW_BANK_TRANSFER_TAB = false;

/** The Settings pages. The sidebar item stays but goes nowhere, links into Settings are
 * hidden, and opening a /settings URL goes back to Home. */
export const SHOW_SETTINGS = false;
