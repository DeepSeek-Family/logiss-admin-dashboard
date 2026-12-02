/**
 * Read authorization IDs from an Excel / CSV file in the browser.
 *
 * The file needs one column headed exactly `Authorization ID` (case, spaces,
 * "-" and "_" are ignored, so "authorization_id" also works). Every other
 * column is ignored. Give clients the template from `downloadAuthorizationIdTemplate`.
 */

/** Header clients must use. */
export const AUTHORIZATION_ID_COLUMN = "Authorization ID";

/** Same rule as the server: letters, digits and - _ . / (2–64 chars). */
export const AUTHORIZATION_CODE_PATTERN = /^[A-Z0-9][A-Z0-9\-_./]{1,63}$/;

/** Rows scanned for the header row (title rows above the table are allowed). */
const HEADER_SEARCH_ROWS = 10;

const normalizeHeader = (value: unknown) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[\s\-_]/g, "");

const EXPECTED_HEADER = normalizeHeader(AUTHORIZATION_ID_COLUMN);

export const normalizeAuthorizationCode = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toUpperCase();

export type AuthorizationIdFileResult = {
  /** Valid, unique, upper-cased IDs in file order. */
  codes: string[];
  /** Values that break the ID rule. */
  invalid: string[];
  /** Repeated inside the file (each counted once). */
  duplicatesInFile: number;
};

export const readAuthorizationIdsFile = async (file: File): Promise<AuthorizationIdFileResult> => {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", dense: true });

  for (const sheetName of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
      header: 1,
      raw: false, // numbers as shown (e.g. 00123 stays 00123 when stored as text)
      blankrows: false,
      defval: "",
    });

    const headerIndex = rows
      .slice(0, HEADER_SEARCH_ROWS)
      .findIndex((row) => row.some((cell) => normalizeHeader(cell) === EXPECTED_HEADER));
    if (headerIndex === -1) continue;

    const column = rows[headerIndex].findIndex(
      (cell) => normalizeHeader(cell) === EXPECTED_HEADER,
    );
    const seen = new Set<string>();
    const codes: string[] = [];
    const invalid: string[] = [];
    let duplicatesInFile = 0;

    for (const row of rows.slice(headerIndex + 1)) {
      const code = normalizeAuthorizationCode(row[column]);
      if (!code) continue;
      if (seen.has(code)) {
        duplicatesInFile += 1;
        continue;
      }
      seen.add(code);
      if (AUTHORIZATION_CODE_PATTERN.test(code)) codes.push(code);
      else invalid.push(code);
    }

    return { codes, invalid, duplicatesInFile };
  }

  throw new Error(`No "${AUTHORIZATION_ID_COLUMN}" column found. Use the template's header.`);
};

/** Downloads an .xlsx with the expected header and two sample rows. */
export const downloadAuthorizationIdTemplate = async () => {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.aoa_to_sheet([
    [AUTHORIZATION_ID_COLUMN],
    ["AUTH-0001"],
    ["AUTH-0002"],
  ]);
  sheet["!cols"] = [{ wch: 24 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Authorization IDs");
  XLSX.writeFile(workbook, "authorization-ids-template.xlsx");
};
