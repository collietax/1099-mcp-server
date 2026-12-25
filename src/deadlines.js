export function deadlines(tax_year) {
  if (tax_year !== 2026) throw new Error("This tool holds the due dates for forms that report 2026 payments only.");
  return {
    tax_year,
    "1099-NEC": { recipient: "2027-02-01", irs_paper: "2027-02-01", irs_efile: "2027-02-01" },
    "1099-MISC": { recipient: "2027-02-01", recipient_box_8_or_10: "2027-02-16", irs_paper: "2027-03-01", irs_efile: "2027-03-31" },
    source: "https://www.irs.gov/instructions/i1099mec",
  };
}
